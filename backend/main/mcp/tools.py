"""The tool registry.

Two invariants matter here and are covered by tests:

1. No tool takes a user identifier. Cross-user access isn't a permission check
   that could be forgotten, it's simply not expressible — every handler reads
   from `principal.user`.
2. `REGISTRY` is a closed dict keyed by known scopes. An unrecognised scope on a
   token yields no tools, so a tampered scopes list fails closed.
"""

import logging
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from datetime import timezone as dt_timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.utils import timezone

from ..models import Course, CourseSkip
from . import scopes as scope_defs

logger = logging.getLogger(__name__)

MAX_DAYS_AHEAD = 14


class ToolError(Exception):
    """A tool failed in a way the agent should see verbatim (bad arguments,
    a schedule clash, an expired confirmation). Distinct from an unexpected
    exception, which becomes a generic internal error."""


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    scope: str
    input_schema: dict
    handler: object
    is_write: bool = False
    annotations: dict = field(default_factory=dict)

    def describe(self):
        return {
            'name': self.name,
            'description': self.description,
            'inputSchema': self.input_schema,
            # Advisory only — a client may honour these when deciding whether to
            # prompt its user, and a self-hosted agent may ignore them entirely.
            # The real guarantee for writes is the two-step confirmation in
            # AgentPendingWrite, not these hints.
            'annotations': {
                'title': self.name.replace('_', ' '),
                'readOnlyHint': not self.is_write,
                'destructiveHint': False,
                'idempotentHint': not self.is_write,
                'openWorldHint': False,
                **self.annotations,
            },
        }


# ---------------------------------------------------------------------------
# Shared argument handling
# ---------------------------------------------------------------------------

def _resolve_tz(arguments):
    """Return the caller's tzinfo, defaulting to UTC.

    The app stores course times as naive wall-clock and treats them as UTC
    (see availability.py). That's invisible inside the app, but a tool called
    "today's schedule" makes it visible: for a student in UTC-5 at 8pm, UTC has
    already rolled over to tomorrow. Letting the agent state a timezone makes
    the answer right; defaulting to UTC keeps parity with the app.
    """
    name = arguments.get('timezone')
    if not name:
        # datetime.timezone.utc, not django.utils.timezone.utc — the latter was
        # removed in Django 5.0 and this project runs 6.0.
        return dt_timezone.utc
    try:
        return ZoneInfo(str(name))
    except (ZoneInfoNotFoundError, ValueError):
        raise ToolError(f"Unknown timezone: {name}")


def _tz_label(arguments):
    """The timezone name a date-bearing response resolved under.

    Echoed back so the agent can see which day boundary produced the answer
    instead of assuming it was the user's. Without it, a UTC-defaulted reply
    naming tomorrow's date is indistinguishable from a correct one.
    """
    tz = _resolve_tz(arguments)
    return getattr(tz, 'key', None) or 'UTC'


def _resolve_day(arguments):
    raw = arguments.get('date')
    if raw:
        try:
            return datetime.strptime(str(raw), '%Y-%m-%d').date()
        except (TypeError, ValueError):
            raise ToolError('date must be in YYYY-MM-DD format')
    return timezone.now().astimezone(_resolve_tz(arguments)).date()


def _courses_on(user, day):
    """The user's courses that actually run on `day`.

    Mirrors get_busy_blocks' weekday matching, then drops occurrences the user
    has explicitly skipped for an event. The app's schedule renderer hides those
    (ScheduleSkipView); a tool that didn't would confidently tell someone to
    attend a class they already opted out of.
    """
    from ..availability import _DAY_ABBR, parse_rep_days

    abbr = _DAY_ABBR[day.weekday()]
    active = Course.objects.filter(user=user, start_date__lte=day, end_date__gte=day)
    skipped = set(
        CourseSkip.objects.filter(user=user, date=day).values_list('course_id', flat=True)
    )
    out = []
    for c in active:
        if c.pk in skipped:
            continue
        if abbr in parse_rep_days(c.rep_date):
            out.append(c)
    return out


def _hhmm(t):
    return t.strftime('%H:%M') if t else None


# ---------------------------------------------------------------------------
# Read tools
# ---------------------------------------------------------------------------

def _get_today_schedule(principal, arguments):
    day = _resolve_day(arguments)
    courses = sorted(_courses_on(principal.user, day), key=lambda c: (c.start_time, c.course_id))
    return {
        'date': day.isoformat(),
        'timezone': _tz_label(arguments),
        'classes': [
            {
                'course_id': c.course_id,
                'course_name': c.course_name,
                'start_time': _hhmm(c.start_time),
                'end_time': _hhmm(c.end_time),
                'classroom': c.classroom,
                'is_lab': c.is_lab,
            }
            for c in courses
        ],
    }


def _get_free_busy(principal, arguments):
    from ..availability import get_busy_blocks, get_current_status, get_free_slots
    from ..views import _fetch_events_for_day, _get_day_window

    user = principal.user
    day = _resolve_day(arguments)
    now = timezone.now()

    try:
        min_duration = max(15, int(arguments.get('min_duration_minutes', 30)))
    except (TypeError, ValueError):
        raise ToolError('min_duration_minutes must be a number')

    has_courses = Course.objects.filter(user=user).exists()
    active = Course.objects.filter(user=user, start_date__lte=day, end_date__gte=day) if has_courses else []
    events = _fetch_events_for_day([user.id], day).filter(user=user)

    busy = get_busy_blocks(active, events, day)
    status_data = get_current_status(busy, now, has_courses=has_courses)
    window_start, window_end = _get_day_window(day)
    free = get_free_slots(busy, window_start, window_end, min_duration_minutes=min_duration)

    return {
        'date': day.isoformat(),
        'timezone': _tz_label(arguments),
        **status_data,
        # Intervals only, never titles — the same rule the friends availability
        # endpoint enforces, kept here so no later scope change can leak a
        # calendar subject line through this tool.
        'free_slots': [{'start': s.isoformat(), 'end': e.isoformat()} for s, e in free],
    }


def _get_unread_count(principal, arguments):
    from ..models import ChatRoomMember, Message
    from ..views import _blocked_user_ids

    me = principal.user
    memberships = list(
        ChatRoomMember.objects.filter(user=me)
        .select_related('room')
        .values('room_id', 'last_read_at', 'room__is_active')
    )
    blocked = _blocked_user_ids(me)
    total = 0
    for m in memberships:
        if not m['room__is_active']:
            continue
        qs = Message.objects.filter(room_id=m['room_id'], is_removed=False).exclude(sender=me)
        if blocked:
            qs = qs.exclude(sender_id__in=blocked)
        if m['last_read_at']:
            qs = qs.filter(created_at__gt=m['last_read_at'])
        total += qs.count()
    # Count only. No room names, no senders, no previews — an agent has no
    # business reading message content through this bridge.
    return {'total': total}


def _get_shared_free_slots(principal, arguments):
    from ..availability import get_busy_blocks, get_shared_free_slots
    from ..utils import users_by_username
    from ..views import _fetch_events_for_day, _get_day_window, _visible_friend_ids

    me = principal.user
    raw_names = arguments.get('usernames') or []
    if not isinstance(raw_names, list):
        raise ToolError('usernames must be a list of strings')

    try:
        min_duration = max(15, int(arguments.get('min_duration_minutes', 30)))
    except (TypeError, ValueError):
        raise ToolError('min_duration_minutes must be a number')

    visible = _visible_friend_ids(me)

    # Unknown usernames and non-friends are both silently dropped, and the
    # response never says which happened. Distinguishing them would turn this
    # tool into a username-existence oracle and a friendship-status probe for
    # anyone holding a token.
    #
    # The match is case-insensitive: because that silent drop is indistinguishable
    # from a real miss, a case-sensitive lookup here returned the caller's own
    # calendar labelled as a shared one, with nothing to signal the mismatch.
    matched = {
        u.id: u.username
        for u in users_by_username(raw_names)
        if u.id in visible
    }
    valid_ids = list({me.id} | set(matched.keys()))

    single = arguments.get('date')
    if single:
        days = [_resolve_day(arguments)]
    else:
        try:
            days_ahead = min(int(arguments.get('days_ahead', 7)), MAX_DAYS_AHEAD)
        except (TypeError, ValueError):
            raise ToolError('days_ahead must be a number')
        days_ahead = max(1, days_ahead)
        start = timezone.now().astimezone(_resolve_tz(arguments)).date()
        days = [start + timedelta(days=i) for i in range(days_ahead)]

    slots = []
    for day in days:
        window_start, window_end = _get_day_window(day)
        courses = Course.objects.filter(user_id__in=valid_ids, start_date__lte=day, end_date__gte=day)
        events = _fetch_events_for_day(valid_ids, day)

        courses_by_user = {}
        for c in courses:
            courses_by_user.setdefault(c.user_id, []).append(c)
        events_by_user = {}
        for ev in events:
            events_by_user.setdefault(ev.user_id, []).append(ev)

        all_busy = [
            get_busy_blocks(courses_by_user.get(uid, []), events_by_user.get(uid, []), day)
            for uid in valid_ids
        ]
        for s, e in get_shared_free_slots(all_busy, window_start, window_end, min_duration):
            slots.append({'date': day.isoformat(), 'start': s.isoformat(), 'end': e.isoformat()})

    return {
        'matched_usernames': sorted(matched.values()),
        'timezone': _tz_label(arguments),
        'shared_free_slots': slots,
    }


# ---------------------------------------------------------------------------
# Write tools
#
# Both are two-step: no confirmation_token means preview-and-return, a valid one
# means commit. See confirm.py for why that's enforced here rather than left to
# the client's own confirmation prompt.
# ---------------------------------------------------------------------------

def _normalised_for_hash(arguments, keys):
    """The subset of arguments that the confirmation token is bound to.

    confirmation_token itself is excluded, everything else that affects what
    gets written is included — so an agent can't preview one thing and commit
    another.
    """
    return {k: arguments.get(k) for k in keys if k in arguments}


_CLASS_KEYS = ('course_id', 'course_name', 'start_date', 'end_date', 'start_time',
               'end_time', 'rep_date', 'classroom', 'is_lab', 'sections')


def _validated_course(payload):
    from ..serializers import AgentCourseCreateSerializer
    from rest_framework import serializers as drf_serializers

    ser = AgentCourseCreateSerializer(data=payload)
    try:
        ser.is_valid(raise_exception=True)
    except drf_serializers.ValidationError as exc:
        raise ToolError(f'Invalid class details: {exc.detail}')
    return ser.validated_data


def _class_overlaps(user, candidates):
    """Overlap check reusing the add-page's rule so an agent-created class and a
    hand-added one behave identically. Strict-< (touching boundaries are fine)."""
    from ..views import _slot_to_minutes, _parse_rep_days, _find_overlap_day

    slots = []
    for cd in candidates:
        s = _slot_to_minutes(cd['start_time'].strftime('%H:%M'))
        e = _slot_to_minutes(cd['end_time'].strftime('%H:%M'))
        slots.append({'cd': cd, 'days': _parse_rep_days(cd['rep_date']), 's': s, 'e': e})

    found = []
    for i, a in enumerate(slots):
        for b in slots[i + 1:]:
            day = _find_overlap_day(a['days'], a['s'], a['e'], b['days'], b['s'], b['e'])
            if day:
                found.append({
                    'kind': 'incoming_vs_incoming', 'day': day,
                    'a': a['cd']['course_id'], 'b': b['cd']['course_id'],
                })

    for ex in Course.objects.filter(user=user):
        ex_s = (ex.start_time.hour * 60 + ex.start_time.minute) if ex.start_time else None
        ex_e = (ex.end_time.hour * 60 + ex.end_time.minute) if ex.end_time else None
        if ex_s is None or ex_e is None:
            continue
        ex_days = _parse_rep_days(ex.rep_date)
        for a in slots:
            day = _find_overlap_day(a['days'], a['s'], a['e'], ex_days, ex_s, ex_e)
            if day:
                found.append({
                    'kind': 'incoming_vs_existing', 'day': day,
                    'a': a['cd']['course_id'], 'b': ex.course_id,
                })
    return found


def _create_class(principal, arguments):
    from django.db import transaction
    from . import confirm

    user = principal.user
    raw_sections = arguments.get('sections') or []
    if not isinstance(raw_sections, list):
        raise ToolError('sections must be a list of objects')

    parent_payload = {k: arguments.get(k) for k in
                      ('course_id', 'course_name', 'start_date', 'end_date',
                       'start_time', 'end_time', 'rep_date', 'classroom')}
    parent_payload['is_lab'] = bool(arguments.get('is_lab', False))
    parent = _validated_course(parent_payload)

    children = []
    for sec in raw_sections:
        if not isinstance(sec, dict):
            raise ToolError('each section must be an object')
        merged = {**parent_payload, **sec}
        merged['is_lab'] = bool(sec.get('is_lab', True))
        children.append(_validated_course(merged))

    candidates = [parent] + children
    overlaps = _class_overlaps(user, candidates)

    def _shape(cd):
        return {
            'course_id': cd['course_id'], 'course_name': cd['course_name'],
            'start_date': cd['start_date'].isoformat(), 'end_date': cd['end_date'].isoformat(),
            'start_time': _hhmm(cd['start_time']), 'end_time': _hhmm(cd['end_time']),
            'rep_date': cd['rep_date'], 'classroom': cd['classroom'], 'is_lab': cd['is_lab'],
        }

    preview = {'course': _shape(parent), 'sections': [_shape(c) for c in children]}
    bound = _normalised_for_hash(arguments, _CLASS_KEYS)
    token = arguments.get('confirmation_token')

    if not token:
        if overlaps:
            # Surfaced in the preview rather than blocking: the user may well
            # want both blocks. They just shouldn't find out after the fact.
            preview['overlaps'] = overlaps
        return {
            'status': 'preview',
            'confirmation_token': confirm.issue(user, 'create_class', bound),
            'preview': preview,
            'message': 'Nothing has been saved yet. Show these details to the user, '
                       'then call create_class again with the confirmation_token.',
        }

    try:
        row, previous = confirm.redeem(user, 'create_class', str(token), bound)
    except confirm.ConfirmationError as exc:
        raise ToolError(str(exc))
    if previous is not None:
        return previous

    with transaction.atomic():
        # has_ai_content stays False: it gates the weeks/exams/assignments panels
        # in class.jsx, and an agent-created course has none of that content.
        created = Course.objects.create(user=user, **parent)
        for child in children:
            # Parented to the row we just made — never to a caller-supplied id.
            Course.objects.create(user=user, parent_course=created, **child)

    result = {
        'status': 'created',
        'course': {'id': created.pk, **_shape(parent)},
        'sections_created': len(children),
    }
    confirm.mark_consumed(row, created.pk, result)
    logger.info('mcp.create_class user_id=%s course_id=%s sections=%s',
                user.id, created.pk, len(children))
    return result


_EVENT_KEYS = ('name', 'date', 'start_time', 'end_time', 'location',
               'is_repeating', 'repeat_days', 'color', 'on_conflict')


def _resolve_invitees(user, raw_names):
    """(sorted friend ids, display usernames) for `raw_names`, strictly.

    get_shared_free_slots drops names it can't resolve; this must not. A
    silently dropped invitee is invisible at every later step — the user
    confirms an event believing someone was invited, and nothing ever reaches
    them. So an unresolved name is an error, not an omission.

    It still won't say *why* a name failed. "No such account" and "not your
    friend" share one message, so the tool can't be used to ask questions about
    accounts the caller couldn't already see in their own friends list.
    """
    from ..utils import users_by_username
    from ..views import _visible_friend_ids

    if raw_names is None:
        return [], []
    if not isinstance(raw_names, list):
        raise ToolError('invite_usernames must be a list of strings')
    if not raw_names:
        return [], []

    # _visible_friend_ids, so someone blocked in either direction is simply not
    # invitable — matching what the app's own event POST does.
    visible = _visible_friend_ids(user)
    found = {
        u.username.lower(): u
        for u in users_by_username(raw_names)
        if u.id in visible and u.id != user.id
    }

    unmatched = sorted({str(n) for n in raw_names if str(n).lower() not in found})
    if unmatched:
        raise ToolError(
            'Not among your friends on Timetify: ' + ', '.join(unmatched) +
            '. Check the spelling, or add them as a friend in the app first.'
        )

    picked = {u.id: u.username for u in found.values()}
    return sorted(picked), sorted(picked.values(), key=str.lower)


def _create_event(principal, arguments):
    from django.db import transaction
    from rest_framework import serializers as drf_serializers

    from ..models import ChatRoom, ChatRoomMember, Event, EventInvite
    from ..serializers import EventCreateSerializer
    from ..views import (_active_restriction, _apply_skips, _collect_event_conflicts,
                         _target_event_days)
    from . import confirm

    user = principal.user

    # The app's own event POST never checks this, but an agent path is new
    # surface and a muted user shouldn't gain a way around the restriction.
    for kind in ('snap_posting', 'chat_messaging'):
        restriction = _active_restriction(user, kind)
        if restriction:
            raise ToolError('Your account is currently restricted from creating content.')

    on_conflict = str(arguments.get('on_conflict') or 'fail').lower()
    if on_conflict not in ('fail', 'skip', 'keep_both'):
        raise ToolError("on_conflict must be one of: fail, skip, keep_both")

    payload = {k: arguments.get(k) for k in
               ('name', 'date', 'start_time', 'end_time', 'location', 'is_repeating', 'repeat_days',
                'color')
               if arguments.get(k) is not None}
    # Still forced, not defaulted: an agent never makes an event public or opens
    # it to join requests. Invites are fine alongside PRIVATE — an invite row
    # grants full detail on its own (see EventDetailView._get_visible).
    payload['visibility'] = Event.VISIBILITY_PRIVATE
    payload['allow_join_requests'] = False

    if arguments.get('source_chat_room_id'):
        raise ToolError(
            'This tool cannot post an event card into a chat. Create the event, '
            'then share it from the app.'
        )

    invite_ids, invite_names = _resolve_invitees(user, arguments.get('invite_usernames'))
    create_chat = bool(arguments.get('create_chat', False))

    ser = EventCreateSerializer(data={**payload, 'invite_user_ids': [], 'create_chat': False},
                                context={'request': None})
    try:
        ser.is_valid(raise_exception=True)
    except drf_serializers.ValidationError as exc:
        raise ToolError(f'Invalid event details: {exc.detail}')

    data = dict(ser.validated_data)
    data.pop('invite_user_ids', None)
    data.pop('create_chat', None)

    # Split by whose clash it is. The host resolves their own (skip / keep both);
    # they can't decide for an invitee, who makes that choice on accepting. So
    # invitee clashes are surfaced for acknowledgement rather than resolution —
    # confirming the preview is the acknowledgement, which is what
    # proceed_invitee_conflicts means on the app's own POST.
    all_conflicts = _collect_event_conflicts(user, invite_ids, data)
    conflicts = [c for c in all_conflicts if c['user_id'] == user.id]
    invitee_conflicts = [c for c in all_conflicts if c['user_id'] != user.id]

    preview = {
        'name': data['name'],
        'date': data['date'].isoformat(),
        'start_time': _hhmm(data['start_time']),
        'end_time': _hhmm(data['end_time']),
        'location': data.get('location', ''),
        'is_repeating': data.get('is_repeating', False),
        'repeat_days': data.get('repeat_days', ''),
        'color': data.get('color', Event.COLOR_COBALT),
        'visibility': 'PRIVATE',
        'invites': invite_names,
        'creates_chat_room': create_chat,
        'chat_room': None,
    }
    # Bind the *resolved* ids, not the raw strings. Hashing the strings would
    # make ["JaeHyun"] and ["jaehyun"] two different payloads and break an
    # otherwise-valid token; omitting invites altogether would let a preview of
    # a solo event be committed with guests attached.
    bound = {
        **_normalised_for_hash(arguments, _EVENT_KEYS),
        'invite_user_ids': invite_ids,
        'create_chat': create_chat,
    }
    token = arguments.get('confirmation_token')

    if not token:
        if conflicts:
            preview['conflicts'] = conflicts
        message = ('Nothing has been saved yet. Show these details to the user, '
                   'then call create_event again with the confirmation_token.')
        if invitee_conflicts:
            preview['invitee_conflicts'] = invitee_conflicts
            message += (' Some invitees already have something booked then. Tell the '
                        'user who, and let them decide whether to invite anyway — '
                        'each invitee sorts out their own clash when they accept.')
        if invite_names:
            message += (' Confirming sends the invites, which appear in those '
                        "friends' notifications.")
        return {
            'status': 'preview',
            'confirmation_token': confirm.issue(user, 'create_event', bound),
            'preview': preview,
            'message': message,
        }

    if conflicts and on_conflict == 'fail':
        raise ToolError(
            'This clashes with something already on the schedule. Ask the user whether '
            'to skip the clashing block (on_conflict="skip") or keep both '
            '(on_conflict="keep_both"), then call again.'
        )

    try:
        row, previous = confirm.redeem(user, 'create_event', str(token), bound)
    except confirm.ConfirmationError as exc:
        raise ToolError(str(exc))
    if previous is not None:
        return previous

    room = None
    with transaction.atomic():
        event = Event.objects.create(creator=user, **data)
        if conflicts and on_conflict == 'skip':
            target_days = _target_event_days(data['date'], data.get('is_repeating', False),
                                             data.get('repeat_days', ''))
            target_date = data['date'] if not data.get('is_repeating', False) else None
            _apply_skips(user, conflicts, event, target_days, target_date)

        if create_chat:
            room = ChatRoom.objects.create(
                room_type=ChatRoom.ROOM_GROUP,
                name=event.name[:80],
                created_by=user,
            )
            ChatRoomMember.objects.create(room=room, user=user, is_admin=True)
            event.chat_room = room
            event.save(update_fields=['chat_room'])

        if invite_ids:
            EventInvite.objects.bulk_create([
                EventInvite(event=event, invitee_id=uid) for uid in invite_ids
            ])

    result = {
        'status': 'created',
        'event': {'id': event.pk, **preview, 'chat_room': room.pk if room else None},
    }
    confirm.mark_consumed(row, event.pk, result)
    logger.info('mcp.create_event user_id=%s event_id=%s on_conflict=%s invites=%s chat=%s',
                user.id, event.pk, on_conflict, len(invite_ids), bool(room))
    return result


# ---------------------------------------------------------------------------
# Registry
# ---------------------------------------------------------------------------

_DATE_ARG = {'type': 'string', 'description': 'Target date as YYYY-MM-DD. Defaults to today.'}
_TZ_ARG = {
    'type': 'string',
    'description': "IANA timezone (e.g. 'America/Toronto') used to decide what "
                   "'today' means. Always pass the user's own timezone when you "
                   "know it: this defaults to UTC, so late-evening callers west "
                   "of UTC get tomorrow's date instead of today's.",
}

REGISTRY = {}


def register(tool):
    REGISTRY[tool.name] = tool
    return tool


register(Tool(
    name='get_today_schedule',
    description=(
        "Get the user's classes for a given day, in their own timetable. "
        "Skipped occurrences are already excluded."
    ),
    scope=scope_defs.SCHEDULE_READ,
    input_schema={
        'type': 'object',
        'properties': {'date': _DATE_ARG, 'timezone': _TZ_ARG},
        'additionalProperties': False,
    },
    handler=_get_today_schedule,
))

register(Tool(
    name='get_free_busy',
    description=(
        "Get the user's current free/busy status and their free time slots for a "
        "day. Returns time intervals only — never the names of calendar entries."
    ),
    scope=scope_defs.AVAILABILITY_READ,
    input_schema={
        'type': 'object',
        'properties': {
            'date': _DATE_ARG,
            'timezone': _TZ_ARG,
            'min_duration_minutes': {'type': 'integer', 'description': 'Smallest gap to report. Default 30.'},
        },
        'additionalProperties': False,
    },
    handler=_get_free_busy,
))

register(Tool(
    name='get_unread_count',
    description="Get the total number of unread chat messages. Returns a count only, never message content.",
    scope=scope_defs.UNREAD_READ,
    input_schema={'type': 'object', 'properties': {}, 'additionalProperties': False},
    handler=_get_unread_count,
))

register(Tool(
    name='get_shared_free_slots',
    description=(
        "Find time slots where the user and the named friends are all free — "
        "useful for suggesting when a group could meet. Usernames that are not "
        "the user's friends are ignored."
    ),
    scope=scope_defs.FRIENDS_READ,
    input_schema={
        'type': 'object',
        'properties': {
            'usernames': {
                'type': 'array',
                'items': {'type': 'string'},
                'description': "Friends' usernames to intersect availability with.",
            },
            'date': {'type': 'string', 'description': 'Single day as YYYY-MM-DD. Omit to scan forward from today.'},
            'days_ahead': {'type': 'integer', 'description': f'Days to scan when no date is given. Max {MAX_DAYS_AHEAD}, default 7.'},
            'min_duration_minutes': {'type': 'integer', 'description': 'Smallest shared gap to report. Default 30.'},
            'timezone': _TZ_ARG,
        },
        'additionalProperties': False,
    },
    handler=_get_shared_free_slots,
))


_CONFIRM_ARG = {
    'type': 'string',
    'description': 'Token from a previous preview call. Omit on the first call: '
                   'you will get a preview and a token back, and nothing is saved '
                   'until you call again with it.',
}

_COURSE_FIELDS = {
    'course_id': {'type': 'string', 'description': "Course code, e.g. 'CHEM 101'."},
    'course_name': {'type': 'string'},
    'start_date': {'type': 'string', 'description': 'First day of term, YYYY-MM-DD.'},
    'end_date': {'type': 'string', 'description': 'Last day of term, YYYY-MM-DD.'},
    'start_time': {'type': 'string', 'description': 'HH:MM, 24-hour.'},
    'end_time': {'type': 'string', 'description': 'HH:MM, 24-hour.'},
    'rep_date': {'type': 'string', 'description': 'Comma-separated weekdays, e.g. MON,WED,FRI.'},
    'classroom': {'type': 'string'},
    'is_lab': {'type': 'boolean', 'description': 'True for a lab or tutorial section.'},
}

register(Tool(
    name='create_class',
    description=(
        "Add a class to the user's timetable. Two-step: call without a "
        "confirmation_token to get a preview (including any clashes with existing "
        "classes) and a token, show that to the user, then call again with the "
        "token to save. Pass `sections` for lab or tutorial sections of the same "
        "course. If you parsed these details from a syllabus, show the user what "
        "you extracted before confirming."
    ),
    scope=scope_defs.SCHEDULE_WRITE,
    is_write=True,
    input_schema={
        'type': 'object',
        'properties': {
            **_COURSE_FIELDS,
            'sections': {
                'type': 'array',
                'description': 'Lab/tutorial sections. Each may override any field above.',
                'items': {'type': 'object', 'properties': _COURSE_FIELDS},
            },
            'confirmation_token': _CONFIRM_ARG,
        },
        'required': ['course_id', 'course_name', 'start_date', 'end_date',
                     'start_time', 'end_time', 'rep_date', 'classroom'],
    },
    handler=_create_class,
))

register(Tool(
    name='create_event',
    description=(
        "Add an event to the user's calendar, optionally inviting friends. "
        "Two-step: call without a confirmation_token to get a preview and a "
        "token, show that to the user, then call again with the token to save. "
        "Confirming is what sends the invites, so show who is on the list. "
        "Events are always private; only the user's own friends can be invited."
    ),
    scope=scope_defs.EVENTS_WRITE,
    is_write=True,
    input_schema={
        'type': 'object',
        'properties': {
            'name': {'type': 'string'},
            'date': {'type': 'string', 'description': 'YYYY-MM-DD. For a repeating event, the first occurrence.'},
            'start_time': {'type': 'string', 'description': 'HH:MM, 24-hour.'},
            'end_time': {'type': 'string', 'description': 'HH:MM, 24-hour.'},
            'location': {'type': 'string'},
            'is_repeating': {'type': 'boolean'},
            'repeat_days': {'type': 'string', 'description': 'Comma-separated weekdays when is_repeating is true.'},
            'color': {
                'type': 'string',
                'enum': ['cobalt', 'plum', 'berry', 'moss', 'brass', 'graphite'],
                'description': "Colour on the user's calendar. Default 'cobalt' (study "
                               "sessions). The app suggests plum for clubs and societies, "
                               "berry for social plans and birthdays, moss for sport, brass "
                               "for work shifts and graphite for personal appointments.",
            },
            'on_conflict': {
                'type': 'string',
                'enum': ['fail', 'skip', 'keep_both'],
                'description': "What to do if it clashes with the user's own schedule. "
                               "Default 'fail' — ask the user rather than choosing for them. "
                               "Does not apply to invitees' clashes, which they resolve "
                               "themselves on accepting.",
            },
            'invite_usernames': {
                'type': 'array',
                'items': {'type': 'string'},
                'description': "Usernames of friends to invite. Case-insensitive. "
                               "Anyone who is not the user's friend is an error, not a "
                               "silent skip, so the whole list is rejected until it is "
                               "correct. Omit for an event on the user's own calendar.",
            },
            'create_chat': {
                'type': 'boolean',
                'description': 'Also open a group chat named after the event. '
                               'Default false — only pass true if the user asked for one.',
            },
            'confirmation_token': _CONFIRM_ARG,
        },
        'required': ['name', 'date', 'start_time', 'end_time'],
    },
    handler=_create_event,
))


def for_scopes(granted):
    """Tools reachable with `granted`. Unknown scopes match nothing."""
    return [t for t in REGISTRY.values() if t.scope in granted]


def get(name, granted):
    tool = REGISTRY.get(name)
    if tool is None or tool.scope not in granted:
        # Same answer for "no such tool" and "not in scope": knowing which
        # tools exist beyond a token's grant isn't useful to a caller.
        return None
    return tool
