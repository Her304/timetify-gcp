import secrets
import uuid
from datetime import time

from django.db import models
from django.contrib.auth.models import AbstractUser
from django.db.models.functions import Lower
from django.utils.text import slugify
from django.utils import timezone

class CustomUser(AbstractUser):
    university = models.CharField(max_length=100, blank=False)
    major = models.CharField(max_length=30, blank=False)
    grad_year = models.PositiveIntegerField()
    email = models.EmailField(blank=False, unique=True)
    # New address awaiting confirmation via the emailed verification link. The
    # live `email` above is only swapped to this once the user clicks through;
    # until then it's just a staging value for the "pending" UI hint.
    pending_email = models.EmailField(null=True, blank=True)
    temp_password = models.CharField(max_length=128, null=True, blank=True)
    is_temp_password = models.BooleanField(default=False)
    # Throttled (~60s) on every authenticated request by LastSeenMiddleware.
    # Indexed so the friends page can sort/filter by recency cheaply.
    last_seen = models.DateTimeField(null=True, blank=True, db_index=True)
    profile_picture = models.ImageField(upload_to='profile_pictures/', null=True, blank=True)
    # Set at sign-up: a record that the user accepted the terms, privacy policy
    # and community guidelines (required gate), plus their optional consent to
    # receive product/blog/promotional emails.
    accepted_terms = models.BooleanField(default=False)
    marketing_opt_in = models.BooleanField(default=False)
    # False until the new-user coach-mark tour is finished/skipped; drives whether
    # the onboarding overlay shows on load.
    onboarding_completed = models.BooleanField(default=False)
    # Stable, reusable code that backs this user's personal invite link/QR
    # (/invite/<code>). Generated lazily on first access so existing users pick
    # one up too; unguessable so a link can't be reverse-enumerated from an id.
    invite_code = models.CharField(max_length=22, unique=True, null=True, blank=True, db_index=True)

    REQUIRED_FIELDS = ['email', 'university', 'major', 'grad_year']

    class Meta(AbstractUser.Meta):
        constraints = [
            # AbstractUser's own username constraint is case-SENSITIVE, so
            # "Admin" and "admin" would otherwise coexist while login resolves
            # both to whichever was created first (see canonical_username()).
            # Same reasoning for email, where two spellings are one real mailbox.
            # RegisterSerializer validates these in Python too; the constraint is
            # what closes the concurrent-signup race and covers non-serializer
            # paths like createsuperuser.
            models.UniqueConstraint(
                Lower('username'),
                name='customuser_username_ci_unique',
                violation_error_message='that username is already taken.',
            ),
            models.UniqueConstraint(
                Lower('email'),
                name='customuser_email_ci_unique',
                violation_error_message='an account with this email already exists.',
            ),
        ]

    def __str__(self):
        return self.username

    def get_or_create_invite_code(self):
        """Return this user's invite code, minting and persisting one on first use.
        Retries on the (astronomically unlikely) unique collision."""
        if self.invite_code:
            return self.invite_code
        for _ in range(5):
            code = secrets.token_urlsafe(16)[:22]
            if not CustomUser.objects.filter(invite_code=code).exists():
                self.invite_code = code
                self.save(update_fields=['invite_code'])
                return code
        raise RuntimeError("could not allocate a unique invite code")

# Course Model
class Course(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='courses')
    course_id = models.CharField(max_length=20)
    course_name = models.CharField(max_length=200)
    start_date = models.DateField()
    end_date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    rep_date = models.CharField(max_length=100)
    classroom = models.CharField(max_length=100)
    course_outline = models.FileField(upload_to='course_outlines/', null=True, blank=True)
    has_ai_content = models.BooleanField(default=False)
    parent_course = models.ForeignKey('self', on_delete=models.CASCADE, null=True, blank=True, related_name='child_courses')
    is_lab = models.BooleanField(default=False)
    # Set when the course came from an LMS sync (see main/lms.py), e.g.
    # "d2l:mylearningspace.wlu.ca:652047". Re-syncing matches on it so a
    # second run updates rather than duplicates. Blank for everything else.
    lms_external_id = models.CharField(max_length=100, blank=True, default='', db_index=True)
    
    def __str__(self):
        return f"{self.course_id} - {self.course_name}"

# Week Model
class Week(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='weeks')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='weeks')
    week_number = models.IntegerField()
    week_date = models.DateField()
    week_topic = models.TextField()
    is_completed = models.BooleanField(default=False)
    
    def __str__(self):
        return f"Week {self.week_number}: {self.course.course_id}"

# Exam Model
class Exam(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='exams')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='exams')
    # Null = date TBA (e.g. a final before the registrar posts the schedule).
    # date_is_estimate = the student accepted our suggested date, so it shows
    # in the app but is kept out of the calendar export.
    exam_date = models.DateTimeField(null=True, blank=True)
    date_is_estimate = models.BooleanField(default=False)
    exam_topic = models.CharField(max_length=200)
    exam_details = models.TextField(blank=True, null=True)
    is_completed = models.BooleanField(default=False)
    # Same as Course.lms_external_id: the LMS's own id for this deadline.
    lms_external_id = models.CharField(max_length=100, blank=True, default='', db_index=True)
    # Link to the item's own page in the LMS ("open in MyLS"). Built server-side
    # from the import's host + ids (main/lms.py `item_url`), never taken from a client.
    lms_url = models.CharField(max_length=500, blank=True, default='')
    
    def __str__(self):
        return f"{self.exam_topic} - {self.course.course_id}"

# Assignment Model
class Assignment(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='assignments')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='assignments')
    # Same TBA / estimate semantics as Exam.exam_date.
    assignment_due = models.DateTimeField(null=True, blank=True)
    date_is_estimate = models.BooleanField(default=False)
    assignment_topic = models.CharField(max_length=200)
    assignment_detail = models.TextField(blank=True, null=True)
    is_completed = models.BooleanField(default=False)
    # Same as Course.lms_external_id: the LMS's own id for this deadline.
    lms_external_id = models.CharField(max_length=100, blank=True, default='', db_index=True)
    # Link to the item's own page in the LMS ("open in MyLS"). Built server-side
    # from the import's host + ids (main/lms.py `item_url`), never taken from a client.
    lms_url = models.CharField(max_length=500, blank=True, default='')
    
    def __str__(self):
        return f"{self.assignment_topic} - {self.course.course_id}"

# Friend Model
class Friend(models.Model):
    PENDING = 0
    ACCEPTED = 1
    REJECTED = 2

    STATUS_CHOICES = [
        (PENDING, 'Pending'),
        (ACCEPTED, 'Accepted'),
        (REJECTED, 'Rejected'),
    ]
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='friends')
    friend = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='befriended_by')
    status = models.IntegerField(default=1)

    class Meta:
        unique_together = ('user', 'friend')

    def __str__(self):
        return f"{self.user.username} -> {self.friend.username} ({self.status})"

# Backend Log Model
class BackendLog(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, null=True, blank=True)
    level = models.CharField(max_length=20)
    message = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"[{self.timestamp}] {self.level}: {self.message[:50]}"


class ReparseLog(models.Model):
    # One row per AI-reparse attempt; used to enforce the 3/24h cap per user.
    # The first analysis of a freshly uploaded outline is NOT logged here —
    # only subsequent "try again" runs from the confirmation page count.
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='reparse_logs')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['user', 'created_at'])]

# Error Report Model
class ErrorReport(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE)
    description = models.TextField()
    frontend_logs = models.TextField()
    backend_logs = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Report by {self.user.username} at {self.created_at}"


def snap_upload_path(instance, filename):
    import uuid, os
    ext = os.path.splitext(filename)[1].lower()
    return f"snaps/{instance.uploader_id}/{uuid.uuid4().hex}{ext}"


class Snap(models.Model):
    MEDIA_PHOTO = 'photo'
    MEDIA_VIDEO = 'video'
    MEDIA_CHOICES = [(MEDIA_PHOTO, 'Photo'), (MEDIA_VIDEO, 'Video')]

    VIS_ALL_FRIENDS = 'all_friends'
    VIS_SELECTED = 'selected'
    VIS_GROUP = 'group'
    VIS_CHOICES = [
        (VIS_ALL_FRIENDS, 'All friends'),
        (VIS_SELECTED, 'Selected friends'),
        (VIS_GROUP, 'Snap group'),
    ]

    uploader = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='snaps')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='snaps')
    media_file = models.FileField(upload_to=snap_upload_path)
    media_type = models.CharField(max_length=10, choices=MEDIA_CHOICES)
    caption = models.TextField(blank=True)
    visibility = models.CharField(max_length=16, choices=VIS_CHOICES, default=VIS_ALL_FRIENDS)
    is_removed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()

    class Meta:
        indexes = [
            models.Index(fields=['course', 'expires_at', 'is_removed']),
            models.Index(fields=['uploader', 'created_at']),
        ]
        ordering = ['-created_at']

    def __str__(self):
        return f"Snap #{self.pk} by {self.uploader.username} on {self.course.course_id}"


class SnapAudience(models.Model):
    """
    Dual purpose:
      - For Snap.visibility == 'selected': pre-created rows act as the allowlist.
      - For Snap.visibility == 'all_friends': rows are created lazily on first view to
        track `has_viewed` per viewer; absence of a row simply means the viewer hasn't
        opened the snap yet.
    """
    snap = models.ForeignKey(Snap, on_delete=models.CASCADE, related_name='audience')
    viewer = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='snap_views')
    has_viewed = models.BooleanField(default=False)
    viewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ('snap', 'viewer')
        indexes = [models.Index(fields=['viewer', 'has_viewed'])]

    def __str__(self):
        return f"{self.viewer.username} → snap #{self.snap_id} viewed={self.has_viewed}"


class ChatRoom(models.Model):
    ROOM_DM = 'dm'
    ROOM_GROUP = 'group'
    ROOM_TYPE_CHOICES = [(ROOM_DM, 'DM'), (ROOM_GROUP, 'Group')]

    room_type = models.CharField(max_length=8, choices=ROOM_TYPE_CHOICES, default=ROOM_DM)
    name = models.CharField(max_length=80, null=True, blank=True)
    created_by = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='chat_rooms_created')
    # Reserved for future snap→DM continuation; unused in v1 UI.
    linked_snap = models.ForeignKey(Snap, on_delete=models.SET_NULL, null=True, blank=True, related_name='chat_rooms')
    created_at = models.DateTimeField(auto_now_add=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        indexes = [models.Index(fields=['room_type', 'is_active'])]

    def __str__(self):
        return f"ChatRoom #{self.pk} ({self.room_type})"


class ChatRoomMember(models.Model):
    room = models.ForeignKey(ChatRoom, on_delete=models.CASCADE, related_name='members')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='chat_memberships')
    # Group-only flag; ignored in v1 DM flows.
    is_admin = models.BooleanField(default=False)
    joined_at = models.DateTimeField(auto_now_add=True)
    last_read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ('room', 'user')
        indexes = [models.Index(fields=['user', 'room'])]

    def __str__(self):
        return f"{self.user.username} in room #{self.room_id}"


class Message(models.Model):
    MSG_TEXT = 'text'
    MSG_STUDY_INVITE = 'study_invite'
    MSG_EVENT_CARD = 'event_card'
    MSG_TYPE_CHOICES = [
        (MSG_TEXT, 'Text'),
        (MSG_STUDY_INVITE, 'Study invite'),
        (MSG_EVENT_CARD, 'Event card'),
    ]

    room = models.ForeignKey(ChatRoom, on_delete=models.CASCADE, related_name='messages')
    sender = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='messages_sent')
    content = models.TextField()
    message_type = models.CharField(max_length=16, choices=MSG_TYPE_CHOICES, default=MSG_TEXT)
    # Used by study_invite messages to store proposed_start, proposed_end,
    # suggested_course_id, and status (pending/accepted/declined).
    metadata = models.JSONField(null=True, blank=True)
    reply_to = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='replies')
    # IG-style snap-reply. When set, the chat bubble renders a snap thumbnail
    # card above the text. SET_NULL so the message survives the snap's lifecycle
    # (uploader delete, expiry purge, moderation removal); the UI degrades to a
    # 'snap expired' placeholder once the FK clears.
    replied_snap = models.ForeignKey(Snap, on_delete=models.SET_NULL, null=True, blank=True, related_name='replies_in_chat')
    is_removed = models.BooleanField(default=False)
    removed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['room', '-created_at'])]
        ordering = ['-created_at']

    def __str__(self):
        preview = (self.content or '')[:30]
        return f"Msg #{self.pk} by {self.sender.username}: {preview}"


# ──────────────────────────────────────────────────────────────────────────────
# Moderation: Report / AiReport / SimilarityCheck / Appeal / FunctionRestriction
# / UserBlock.  Pipeline lives in main/management/commands/run_moderation.py.
# ──────────────────────────────────────────────────────────────────────────────

class Report(models.Model):
    CONTENT_SNAP = 'snap'
    CONTENT_CHAT = 'chat_message'
    CONTENT_CHOICES = [(CONTENT_SNAP, 'Snap'), (CONTENT_CHAT, 'Chat message')]

    STATUS_PENDING = 'pending'
    STATUS_AI_REPORTED = 'ai_reported'
    STATUS_APPEAL_PENDING = 'appeal_pending'
    STATUS_APPEAL_ANALYZED = 'appeal_analyzed'
    STATUS_THIRD_LOOP = 'third_loop'
    STATUS_ENFORCED = 'enforced'
    STATUS_APPEAL_UPHELD = 'appeal_upheld'
    STATUS_WARNED = 'warned'
    STATUS_ADMIN_REMOVED = 'admin_removed'
    STATUS_ADMIN_DISMISSED = 'admin_dismissed'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending'),
        (STATUS_AI_REPORTED, 'AI reported'),
        (STATUS_APPEAL_PENDING, 'Appeal pending'),
        (STATUS_APPEAL_ANALYZED, 'Appeal analyzed'),
        (STATUS_THIRD_LOOP, 'Third loop'),
        (STATUS_ENFORCED, 'Enforced'),
        (STATUS_APPEAL_UPHELD, 'Appeal upheld'),
        (STATUS_WARNED, 'Warned'),
        (STATUS_ADMIN_REMOVED, 'Admin removed'),
        (STATUS_ADMIN_DISMISSED, 'Admin dismissed'),
    ]

    reporter = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='reports_filed')
    reported_user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='reports_received')
    content_type = models.CharField(max_length=16, choices=CONTENT_CHOICES)
    snap = models.ForeignKey(Snap, on_delete=models.SET_NULL, null=True, blank=True, related_name='reports')
    chat_message = models.ForeignKey(Message, on_delete=models.SET_NULL, null=True, blank=True, related_name='reports')
    template_reasons = models.JSONField(default=list)
    free_text = models.TextField(blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_PENDING)
    appeal_deadline = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=['status', 'created_at']),
            models.Index(fields=['reported_user', 'status']),
            models.Index(fields=['reporter', 'created_at']),
        ]
        ordering = ['-created_at']

    def __str__(self):
        return f"Report #{self.pk} {self.reporter.username}→{self.reported_user.username} [{self.status}]"


class AiReport(models.Model):
    report = models.ForeignKey(Report, on_delete=models.CASCADE, related_name='ai_reports')
    version = models.PositiveSmallIntegerField()
    provider = models.CharField(max_length=40)
    raw_response = models.JSONField(default=dict)
    report_document = models.TextField()
    violation_likelihood = models.FloatField()
    violation_categories = models.JSONField(default=dict)
    recommended_action = models.CharField(max_length=12)  # remove | warn | dismiss
    generated_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('report', 'version')
        ordering = ['report_id', 'version']

    def __str__(self):
        return f"AiReport v{self.version} for Report #{self.report_id}"


class SimilarityCheck(models.Model):
    report = models.OneToOneField(Report, on_delete=models.CASCADE, related_name='similarity_check')
    ai_report_v1 = models.ForeignKey(AiReport, on_delete=models.CASCADE, related_name='similarity_as_v1')
    ai_report_v2 = models.ForeignKey(AiReport, on_delete=models.CASCADE, related_name='similarity_as_v2')
    similarity_score = models.FloatField()
    provider = models.CharField(max_length=40, default='text-embedding-3-small')
    raw_response = models.JSONField(default=dict, blank=True)
    checked_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Similarity {self.similarity_score:.3f} on Report #{self.report_id}"


class Appeal(models.Model):
    STATUS_PENDING = 'pending'
    STATUS_ENFORCED = 'enforced'
    STATUS_UPHELD = 'upheld'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending'),
        (STATUS_ENFORCED, 'Enforced'),
        (STATUS_UPHELD, 'Upheld'),
    ]

    report = models.OneToOneField(Report, on_delete=models.CASCADE, related_name='appeal')
    reported_user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='appeals')
    reason = models.TextField()
    status = models.CharField(max_length=12, choices=STATUS_CHOICES, default=STATUS_PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Appeal on Report #{self.report_id} [{self.status}]"


class FunctionRestriction(models.Model):
    """A user's posting privileges are revoked for a window. Read by
    SnapUploadView (snap_posting/both) and MessageCreateView
    (chat_messaging/both); rows from `enforce()` set is_active=True and
    a duration based on prior offense count."""
    TYPE_SNAP = 'snap_posting'
    TYPE_CHAT = 'chat_messaging'
    TYPE_BOTH = 'both'
    TYPE_CHOICES = [
        (TYPE_SNAP, 'Snap posting'),
        (TYPE_CHAT, 'Chat messaging'),
        (TYPE_BOTH, 'Both'),
    ]

    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='restrictions')
    restriction_type = models.CharField(max_length=16, choices=TYPE_CHOICES)
    report = models.ForeignKey(Report, on_delete=models.SET_NULL, null=True, blank=True, related_name='restrictions')
    offense_count = models.PositiveSmallIntegerField()
    expires_at = models.DateTimeField(null=True, blank=True)  # null = permanent until lifted
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['user', 'is_active', 'expires_at'])]

    def __str__(self):
        return f"Restriction {self.user.username} {self.restriction_type} offense#{self.offense_count}"


class UserBlock(models.Model):
    REASON_APPEAL = 'appeal_auto'
    REASON_MANUAL = 'manual'
    REASON_CHOICES = [
        (REASON_APPEAL, 'Appeal auto-block'),
        (REASON_MANUAL, 'Manual'),
    ]

    blocker = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='blocks_made')
    blocked = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='blocks_received')
    reason = models.CharField(max_length=16, choices=REASON_CHOICES, default=REASON_MANUAL)
    report = models.ForeignKey(Report, on_delete=models.SET_NULL, null=True, blank=True, related_name='blocks')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('blocker', 'blocked')
        indexes = [models.Index(fields=['blocker', 'blocked'])]

    def __str__(self):
        return f"{self.blocker.username} ⛔ {self.blocked.username}"


# ──────────────────────────────────────────────────────────────────────────────
# Settings & sharing: NotificationPreference + SnapGroup.
# NotificationPreference is read by NotificationsView to filter sections;
# weekly_recap and quiet_hours_* are stored only — gated push/email isn't wired
# yet, see views.py and CLAUDE.md for the current behavior.
# ──────────────────────────────────────────────────────────────────────────────

class NotificationPreference(models.Model):
    user = models.OneToOneField(
        CustomUser, on_delete=models.CASCADE, related_name='noti_prefs'
    )
    snaps_from_friends = models.BooleanField(default=True)
    class_is_live = models.BooleanField(default=True)
    weekly_recap = models.BooleanField(default=False)
    quiet_hours_enabled = models.BooleanField(default=False)
    quiet_hours_start = models.TimeField(default=time(22, 0))
    quiet_hours_end = models.TimeField(default=time(8, 0))
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"NotiPrefs({self.user.username})"


class SnapGroup(models.Model):
    owner = models.ForeignKey(
        CustomUser, on_delete=models.CASCADE, related_name='snap_groups'
    )
    name = models.CharField(max_length=50)
    chat_room = models.OneToOneField(
        'ChatRoom', on_delete=models.SET_NULL, null=True, blank=True,
        related_name='snap_group',
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        indexes = [models.Index(fields=['owner', '-updated_at'])]

    def __str__(self):
        return f"SnapGroup #{self.pk} {self.owner.username}:{self.name}"


class SnapGroupMember(models.Model):
    group = models.ForeignKey(
        SnapGroup, on_delete=models.CASCADE, related_name='members'
    )
    user = models.ForeignKey(
        CustomUser, on_delete=models.CASCADE, related_name='snap_group_memberships'
    )
    added_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('group', 'user')
        indexes = [models.Index(fields=['group', 'user'])]

    def __str__(self):
        return f"{self.user.username} ∈ group #{self.group_id}"


class ExternalCalendarEvent(models.Model):
    """Blocking time slot from an external source (study invite acceptance,
    manual entry, or future calendar-sync import). Used by availability
    computation to mark time as busy beyond course schedule."""
    SOURCE_STUDY_INVITE = 'study_invite'
    SOURCE_MANUAL = 'manual'
    SOURCE_EXTERNAL = 'external'
    SOURCE_CHOICES = [
        (SOURCE_STUDY_INVITE, 'Study invite'),
        (SOURCE_MANUAL, 'Manual'),
        (SOURCE_EXTERNAL, 'External calendar'),
    ]

    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='calendar_events')
    # Title is private — only visible to the owner, never exposed to other users.
    title = models.CharField(max_length=200, default='Busy')
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    is_blocking = models.BooleanField(default=True)
    source = models.CharField(max_length=16, choices=SOURCE_CHOICES, default=SOURCE_MANUAL)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['user', 'starts_at', 'ends_at'])]

    def __str__(self):
        return f"{self.user.username}: {self.title} {self.starts_at}–{self.ends_at}"


class Event(models.Model):
    VISIBILITY_PRIVATE = 'PRIVATE'
    VISIBILITY_PUBLIC = 'PUBLIC'
    # PRIVATE: invitees see full details; other accepted friends of the creator
    # see a redacted "private event" busy block (time + creator avatar only).
    # PUBLIC:  all accepted friends of the creator see full details.
    VISIBILITY_CHOICES = [
        (VISIBILITY_PRIVATE, 'Private'),
        (VISIBILITY_PUBLIC, 'Public'),
    ]

    # Event colours (frontend tokens.js EVENT_COLORS): solid fills with white
    # text, so an event never looks like a course. Exam red, due teal and the
    # shared marigold are reserved for the app and deliberately not offered.
    COLOR_COBALT = 'cobalt'
    COLOR_CHOICES = [
        (COLOR_COBALT, 'Cobalt'),
        ('plum', 'Plum'),
        ('berry', 'Berry'),
        ('moss', 'Moss'),
        ('brass', 'Brass'),
        ('graphite', 'Graphite'),
    ]

    creator = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='events_created')
    name = models.CharField(max_length=100)
    color = models.CharField(max_length=10, choices=COLOR_CHOICES, default=COLOR_COBALT)
    date = models.DateField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    location = models.CharField(max_length=200, blank=True)
    is_repeating = models.BooleanField(default=False)
    # Comma-separated weekday abbreviations, e.g. "MON,WED". Mirrors Course.rep_date.
    repeat_days = models.CharField(max_length=50, blank=True)
    visibility = models.CharField(max_length=8, choices=VISIBILITY_CHOICES, default=VISIBILITY_PRIVATE)
    allow_join_requests = models.BooleanField(default=False)
    chat_room = models.ForeignKey(
        'ChatRoom', on_delete=models.SET_NULL, null=True, blank=True, related_name='events'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            models.Index(fields=['creator', 'date']),
            models.Index(fields=['date', 'start_time']),
        ]

    def __str__(self):
        return f"{self.name} ({self.creator.username} @ {self.date} {self.start_time})"


class EventInvite(models.Model):
    STATUS_PENDING = 'PENDING'
    STATUS_ACCEPTED = 'ACCEPTED'
    STATUS_DECLINED = 'DECLINED'
    # REQUESTED: row created by a non-invited friend asking to join a PUBLIC event
    # with allow_join_requests=True. Awaits creator response; on accept the row
    # transitions to ACCEPTED via the same path as a normal invite-accept.
    STATUS_REQUESTED = 'REQUESTED'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Pending'),
        (STATUS_ACCEPTED, 'Accepted'),
        (STATUS_DECLINED, 'Declined'),
        (STATUS_REQUESTED, 'Requested'),
    ]

    # How the invitee/requester chose to handle a schedule clash at the moment
    # they accepted / requested. For REQUESTED rows this is the requester's
    # stated preference, applied (skip records created) only if the host accepts.
    SKIP_NONE = ''
    SKIP_SKIP = 'skip'        # suppress the clashing course/event occurrence(s)
    SKIP_KEEP_BOTH = 'keep_both'  # leave both blocks on the schedule
    SKIP_PREFERENCE_CHOICES = [
        (SKIP_NONE, 'None'),
        (SKIP_SKIP, 'Skip clashing block'),
        (SKIP_KEEP_BOTH, 'Keep both'),
    ]

    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name='invites')
    invitee = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='event_invites')
    status = models.CharField(max_length=9, choices=STATUS_CHOICES, default=STATUS_PENDING)
    skip_preference = models.CharField(
        max_length=9, choices=SKIP_PREFERENCE_CHOICES, default=SKIP_NONE, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)
    responded_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        unique_together = ('event', 'invitee')
        indexes = [models.Index(fields=['invitee', 'status'])]

    def __str__(self):
        return f"{self.invitee.username} → {self.event.name} [{self.status}]"


class CourseSkip(models.Model):
    """A user's decision to skip one occurrence of a course (on `date`) because
    they committed to `event` that clashes with it. The schedule renderer hides
    the course block on that date. CASCADE on both FKs: deleting either the
    course or the attending event removes the skip (the reason is gone)."""
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='course_skips')
    course = models.ForeignKey(Course, on_delete=models.CASCADE, related_name='skips')
    date = models.DateField()
    event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name='course_skips')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'course', 'date')
        indexes = [models.Index(fields=['user', 'date'])]

    def __str__(self):
        return f"{self.user.username} skips {self.course.course_id} on {self.date}"


class EventOccurrenceSkip(models.Model):
    """A user's decision to skip one occurrence of `skipped_event` (on `date`)
    because they committed to `attending_event` that clashes with it. Mirrors
    CourseSkip for event-vs-event conflicts."""
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='event_skips')
    skipped_event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name='occurrence_skips')
    date = models.DateField()
    attending_event = models.ForeignKey(Event, on_delete=models.CASCADE, related_name='attendance_skips')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('user', 'skipped_event', 'date')
        indexes = [models.Index(fields=['user', 'date'])]

    def __str__(self):
        return f"{self.user.username} skips event {self.skipped_event_id} on {self.date}"


def blog_cover_upload_path(instance, filename):
    import uuid, os
    ext = os.path.splitext(filename)[1].lower()
    return f"blog/{uuid.uuid4().hex}{ext}"


class BlogPost(models.Model):
    author = models.ForeignKey(CustomUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='blog_posts')
    title = models.CharField(max_length=200)
    slug = models.SlugField(max_length=220, unique=True, blank=True)
    cover_image = models.ImageField(upload_to=blog_cover_upload_path, null=True, blank=True)
    excerpt = models.CharField(max_length=300, blank=True)
    content = models.TextField(blank=True)
    is_published = models.BooleanField(default=False)
    # Stamped once, the first time is_published flips True; not reset on unpublish.
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-published_at', '-created_at']
        indexes = [models.Index(fields=['is_published', '-published_at'])]

    def save(self, *args, **kwargs):
        if not self.slug:
            base_slug = slugify(self.title)[:220] or 'post'
            slug = base_slug
            n = 2
            while BlogPost.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                suffix = f'-{n}'
                slug = f'{base_slug[:220 - len(suffix)]}{suffix}'
                n += 1
            self.slug = slug
        if self.is_published and not self.published_at:
            self.published_at = timezone.now()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.title} ({'published' if self.is_published else 'draft'})"


# ---------------------------------------------------------------------------
# AI-agent bridge (MCP). Credentials here are deliberately NOT session
# credentials: they authenticate a narrow tool surface at /mcp/v1/ and can
# never mint a JWT or drive the app as the user. See CLAUDE/agent-mcp.md.
# ---------------------------------------------------------------------------

class AgentCredential(models.Model):
    """Shared shape for anything that authenticates an MCP client.

    Abstract so a future OAuth access-token model inherits the same revocation
    and rate-limit fields rather than duplicating (and drifting from) them.

    Rate-limit state lives on the row rather than in a cache because no CACHES
    backend is configured — Django would fall back to a per-process LocMemCache,
    which on Cloud Run (2 gunicorn workers x N instances) would only ever see a
    fraction of a token's real traffic.
    """
    scopes            = models.JSONField(default=list)
    created_at        = models.DateTimeField(auto_now_add=True)
    # Written at most once a minute (see mcp/auth.py) so a polling agent doesn't
    # cost a DB write per request.
    last_used_at      = models.DateTimeField(null=True, blank=True)
    revoked_at        = models.DateTimeField(null=True, blank=True)
    window_started_at = models.DateTimeField(null=True, blank=True)
    window_count      = models.PositiveIntegerField(default=0)
    write_window_started_at = models.DateTimeField(null=True, blank=True)
    write_window_count      = models.PositiveIntegerField(default=0)

    class Meta:
        abstract = True

    @property
    def is_live(self):
        return self.revoked_at is None


class AgentAccessToken(AgentCredential):
    """A personal access token the user pastes into their own agent's config.

    Only the sha256 of the raw token is stored; the raw value is shown once at
    creation and is unrecoverable afterwards. Plain (unsalted) sha256 rather
    than Django's password hasher because the hash doubles as the lookup key —
    a salted hash couldn't be looked up. Nothing secret is compared in Python,
    so there's no timing side channel to defend here.
    """
    user       = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='agent_tokens')
    name       = models.CharField(max_length=100, blank=True)
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)

    class Meta:
        indexes = [models.Index(fields=['user', 'revoked_at'])]

    def __str__(self):
        return f"AgentToken {self.name or '(unnamed)'} · {self.user.username}"


class OAuthClient(models.Model):
    """An MCP client registered via RFC 7591 dynamic client registration.

    DCR is not optional for this use case: clients like Claude have no
    pre-arranged client_id with us, so without it there is no way for a user to
    connect from a web connector at all. It does mean anyone can create a row
    here — that's inherent to DCR, and why registration is rate-limited and a
    client_id alone grants nothing until a user completes a consent screen.
    """
    client_id     = models.CharField(max_length=64, unique=True, db_index=True)
    # Null for public (PKCE-only) clients, which is what most MCP clients are.
    secret_hash   = models.CharField(max_length=64, null=True, blank=True)
    name          = models.CharField(max_length=200, blank=True)
    redirect_uris = models.JSONField(default=list)
    created_at    = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"OAuthClient {self.name or self.client_id}"


class OAuthAuthorizationCode(models.Model):
    """One-shot code bridging the consent screen and the token endpoint.

    Bound to the client, the exact redirect_uri, and the PKCE challenge, all of
    which are re-checked at redemption — a stolen code is useless without the
    matching verifier. Deliberately short-lived and single-use.
    """
    code           = models.CharField(max_length=64, unique=True, db_index=True)
    client         = models.ForeignKey(OAuthClient, on_delete=models.CASCADE, related_name='codes')
    user           = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='oauth_codes')
    redirect_uri   = models.TextField()
    code_challenge = models.CharField(max_length=128)
    scopes         = models.JSONField(default=list)
    # RFC 8707 resource indicator: which MCP server the client asked the token
    # for. Recorded and carried onto the token, but not enforced anywhere —
    # there is exactly one resource today, so there is nothing to enforce it
    # against. If a second one is ever added, `_resolve_oauth` is where the
    # audience check goes, and it must go in before that resource exists.
    resource       = models.TextField(blank=True)
    expires_at     = models.DateTimeField()
    consumed_at    = models.DateTimeField(null=True, blank=True)
    created_at     = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"AuthCode {self.user.username} → {self.client.client_id}"


class OAuthAccessToken(AgentCredential):
    """An access token issued through the OAuth flow.

    Inherits AgentCredential so revocation, rate limiting and last_used_at
    behave identically to a PAT — mcp/auth.py resolves both to the same
    Principal and nothing downstream knows which kind it got.

    Only hashes are stored, same reasoning as AgentAccessToken: the hash is the
    lookup key, so it can't be salted.
    """
    user              = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='oauth_tokens')
    client            = models.ForeignKey(OAuthClient, on_delete=models.CASCADE, related_name='tokens')
    token_hash        = models.CharField(max_length=64, unique=True, db_index=True)
    # Rotated on every refresh, so a leaked refresh token is single-use and its
    # reuse is detectable.
    refresh_hash      = models.CharField(max_length=64, unique=True, null=True, blank=True, db_index=True)
    expires_at        = models.DateTimeField()
    refresh_expires_at = models.DateTimeField(null=True, blank=True)
    resource          = models.TextField(blank=True)

    class Meta:
        indexes = [models.Index(fields=['user', 'revoked_at'])]

    def __str__(self):
        return f"OAuthToken {self.user.username} · {self.client.name or self.client.client_id}"


class AgentPendingWrite(models.Model):
    """Backs both halves of the agent write protocol.

    Every write tool is two-step: the first call returns a preview plus a
    short-lived `token`, and only a second call carrying that token commits.
    An agent therefore cannot create anything in a single round trip, which
    forces the preview back through the agent (and in practice, in front of the
    user) before anything is saved. Tool annotations and description text can
    only *ask* a client to confirm — a self-hosted agent is free to ignore them,
    so the guarantee has to live server-side.

    `payload_hash` binds the token to the exact previewed content: a token
    obtained for one event can't be replayed to create a different one.

    The same row doubles as the idempotency record. Agents retry; without this,
    one flaky connection turns into five identical courses.
    """
    user         = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='agent_pending_writes')
    token        = models.CharField(max_length=64, unique=True, db_index=True)
    tool         = models.CharField(max_length=64)
    payload_hash = models.CharField(max_length=64)
    expires_at   = models.DateTimeField()
    # Set when the write actually lands, which is also what makes the token
    # single-use and what a retry of the same confirm call reads back.
    consumed_at      = models.DateTimeField(null=True, blank=True)
    result_object_id = models.PositiveIntegerField(null=True, blank=True)
    result_payload   = models.JSONField(null=True, blank=True)
    created_at   = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['user', 'expires_at'])]

    def __str__(self):
        return f"PendingWrite {self.tool} · {self.user.username}"

# ---------------------------------------------------------------------------
# LMS sync (browser extension). See main/lms.py and CLAUDE/lms-sync.md.
# ---------------------------------------------------------------------------

class LmsImport(models.Model):
    """A staged import from a student's LMS, waiting for them to review it.

    The extension writes it (OAuth, `courses:import`); the student reviews and
    saves it from the SPA (JWT). Nothing lands on their timetable until that
    second step, the same contract as a PDF upload.

    `payload` is what the extension read from the LMS (courses + dated items).
    `outlines` maps an LMS course id to the parser's output for that course's
    outline file, stored JSON-safe (dates as ISO strings).
    """
    id         = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user       = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='lms_imports')
    client     = models.ForeignKey('OAuthClient', on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='lms_imports')
    source     = models.CharField(max_length=20)
    host       = models.CharField(max_length=255)
    payload    = models.JSONField(default=dict)
    outlines   = models.JSONField(default=dict)
    # LLM parses spent on this import; summed per user for the daily cap.
    outline_parses = models.PositiveSmallIntegerField(default=0)
    # The reconciler's decisions per LMS course id (main/lms_reconcile.py):
    # which outline items merge into / are superseded by LMS items, and which
    # LMS items look like placeholders.
    reconciled = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)
    applied_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=['user', 'created_at'])]

    def __str__(self):
        return f"LmsImport {self.source}:{self.host} · {self.user.username}"
