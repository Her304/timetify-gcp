import logging
from datetime import timedelta
from rest_framework import serializers
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from .models import (
    Course, Week, Exam, Assignment, Friend, Snap, SnapAudience,
    ChatRoom, ChatRoomMember, Message,
    Report, AiReport, Appeal, UserBlock, FunctionRestriction,
    NotificationPreference, SnapGroup, SnapGroupMember,
    Event, EventInvite, BlogPost, AgentAccessToken,
)

User = get_user_model()
logger = logging.getLogger(__name__)

from django.db.models import Q
from .account_email import send_username_change_notification

PROFILE_PICTURE_MAX_SIZE = 5 * 1024 * 1024  # 5 MB — matches DATA_UPLOAD_MAX_MEMORY_SIZE
PROFILE_PICTURE_ALLOWED_EXT = {'.jpg', '.jpeg', '.png', '.webp'}
_SIG_JPEG = b"\xff\xd8\xff"
_SIG_PNG = b"\x89PNG\r\n\x1a\n"
_SIG_RIFF = b"RIFF"
_SIG_WEBP = b"WEBP"


def validate_owned_course(serializer, value):
    """Reject a Course FK that the requesting user does not own.

    DRF resolves a FK field by primary key alone — it confirms the row exists
    and stops there. Every view below already scopes its *queryset* by
    `course__user=request.user`, but that only governs which objects can be
    read or fetched for update; it says nothing about the value being written
    INTO the FK. Without this check an attacker can POST a Week/Exam/Assignment
    carrying a victim's course id, or PATCH one they own to re-point it at a
    victim's course, and the row lands in the victim's timetable.

    Returns the value unchanged when it is None (the field is nullable on
    Course.parent_course) or genuinely owned.
    """
    if value is None:
        return value
    request = serializer.context.get('request')
    user = getattr(request, 'user', None)
    # No authenticated context means we cannot prove ownership — fail closed
    # rather than waving the reference through.
    if not (user and user.is_authenticated):
        raise serializers.ValidationError("Authentication required to set this course.")
    if not Course.objects.filter(pk=value.pk, user=user).exists():
        # Deliberately the same message for "not yours" and "doesn't exist" so
        # the error can't be used to probe which course ids are real.
        raise serializers.ValidationError("That course does not exist.")
    return value


def validate_profile_picture_file(value):
    """Shared guard for uploaded avatars: size cap + extension/content match.
    Used by both the profile-edit and sign-up serializers."""
    if value is None:
        return value
    if value.size > PROFILE_PICTURE_MAX_SIZE:
        raise serializers.ValidationError("Image must be 5 MB or smaller.")
    name = (getattr(value, 'name', '') or '').lower()
    ext = name[name.rfind('.'):] if '.' in name else ''
    if ext not in PROFILE_PICTURE_ALLOWED_EXT:
        raise serializers.ValidationError("Only JPG, PNG, or WebP images are allowed.")
    head = value.read(16)
    value.seek(0)
    if ext in ('.jpg', '.jpeg'):
        ok = head.startswith(_SIG_JPEG)
    elif ext == '.png':
        ok = head.startswith(_SIG_PNG)
    elif ext == '.webp':
        ok = len(head) >= 12 and head.startswith(_SIG_RIFF) and head[8:12] == _SIG_WEBP
    else:
        ok = False
    if not ok:
        raise serializers.ValidationError("Image content does not match its extension.")
    return value


BLOG_COVER_MAX_SIZE = 5 * 1024 * 1024  # 5 MB, matches profile picture cap


def validate_blog_cover_image(value):
    """Same size/extension/magic-byte guard as validate_profile_picture_file,
    applied to BlogPost.cover_image uploads from the admin authoring form."""
    if value is None:
        return value
    if value.size > BLOG_COVER_MAX_SIZE:
        raise serializers.ValidationError("Image must be 5 MB or smaller.")
    name = (getattr(value, 'name', '') or '').lower()
    ext = name[name.rfind('.'):] if '.' in name else ''
    if ext not in PROFILE_PICTURE_ALLOWED_EXT:
        raise serializers.ValidationError("Only JPG, PNG, or WebP images are allowed.")
    head = value.read(16)
    value.seek(0)
    if ext in ('.jpg', '.jpeg'):
        ok = head.startswith(_SIG_JPEG)
    elif ext == '.png':
        ok = head.startswith(_SIG_PNG)
    elif ext == '.webp':
        ok = len(head) >= 12 and head.startswith(_SIG_RIFF) and head[8:12] == _SIG_WEBP
    else:
        ok = False
    if not ok:
        raise serializers.ValidationError("Image content does not match its extension.")
    return value


class UserSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()
    shared_courses = serializers.SerializerMethodField()
    last_snap_at = serializers.SerializerMethodField()
    profile_picture_url = serializers.SerializerMethodField()
    invite_code = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'pending_email', 'university', 'major', 'grad_year',
            'status', 'shared_courses', 'last_seen', 'last_snap_at',
            'profile_picture', 'profile_picture_url', 'onboarding_completed', 'invite_code',
        ]
        # `username` is editable here (applied immediately, no verification). `email`
        # stays read-only — changing it requires the dedicated verify-the-new-address
        # flow (POST /api/user/change-email/), which is why `pending_email` is exposed
        # read-only so the UI can show a "pending confirmation" hint.
        read_only_fields = ['id', 'email', 'pending_email', 'status', 'shared_courses', 'last_seen', 'last_snap_at', 'profile_picture_url', 'invite_code']
        extra_kwargs = {
            # Raw field is upload-only; clients read profile_picture_url instead.
            'profile_picture': {'write_only': True, 'required': False},
        }

    def get_invite_code(self, obj):
        # Only expose (and lazily mint) the code when the user is serialising
        # themselves — never leak or create codes while rendering other users
        # in friend lists / search results.
        request = self.context.get('request')
        if request and request.user.is_authenticated and request.user.id == obj.id:
            return obj.get_or_create_invite_code()
        return None

    def get_last_snap_at(self, obj):
        # Prefer the precomputed map FriendListView passes via context to avoid N+1s.
        precomputed = self.context.get('last_snap_by_user_id')
        if precomputed is not None:
            ts = precomputed.get(obj.id)
            return ts.isoformat() if ts else None
        return None

    def get_status(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            # Check if there is any friend relationship (pending or accepted)
            # Use Friend model to find relationship between request.user and obj
            friendship = Friend.objects.filter(
                (Q(user=request.user) & Q(friend=obj)) | (Q(user=obj) & Q(friend=request.user))
            ).first()
            if friendship:
                return friendship.status
        return None

    def get_shared_courses(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated or obj.id == request.user.id:
            return []
        my_ids = set(
            Course.objects.filter(user=request.user).values_list('course_id', flat=True)
        )
        if not my_ids:
            return []
        their_ids = list(
            Course.objects.filter(user=obj, course_id__in=my_ids)
            .values_list('course_id', flat=True)
            .distinct()
        )
        return their_ids

    def get_profile_picture_url(self, obj):
        if not obj.profile_picture:
            return None
        try:
            url = obj.profile_picture.url
        except Exception:
            # Storage backend missing the file, malformed name, etc.
            logger.warning("profile_picture.url failed for user_id=%s", obj.id, exc_info=True)
            return None
        request = self.context.get('request')
        if request is not None:
            return request.build_absolute_uri(url)
        return url

    def validate_profile_picture(self, value):
        return validate_profile_picture_file(value)

    def validate_username(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError("username can't be blank.")
        # Reuse AbstractUser's format rules (allowed chars / length).
        for validator in User._meta.get_field('username').validators:
            validator(value)
        # Case-insensitive uniqueness, mirroring how login resolves usernames
        # (username__iexact). Exclude self so re-saving the same name is a no-op.
        qs = User.objects.filter(username__iexact=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("that username is already taken.")
        return value

    def update(self, instance, validated_data):
        # Capture the previous file name as a plain string so we can purge it
        # after a successful swap without touching the updated instance.
        # (FieldFile.delete() calls setattr on its .instance, which would
        # overwrite the newly saved profile_picture back to None.)
        old_name = None
        if 'profile_picture' in validated_data and validated_data['profile_picture'] and instance.profile_picture:
            old_name = instance.profile_picture.name
        # Capture the previous username so we can notify the account holder if it
        # actually changes (best-effort security heads-up, never blocks the save).
        old_username = instance.username
        instance = super().update(instance, validated_data)
        if instance.username != old_username:
            send_username_change_notification(instance, old_username)
        new_name = instance.profile_picture.name if instance.profile_picture else None
        if old_name and old_name != new_name:
            try:
                instance.profile_picture.storage.delete(old_name)
            except Exception:
                logger.warning("Failed to delete previous profile picture for user_id=%s", instance.id, exc_info=True)
        return instance

class PublicUserSerializer(serializers.ModelSerializer):
    """Stripped-down view of a `User` for endpoints that surface strangers
    (friend search results). Drops `email`, `university`, `last_seen` so a
    casual search can't be used to harvest the user table. Keep this in sync
    with whatever the search/result-card UI actually needs.
    """
    status = serializers.SerializerMethodField()
    shared_courses = serializers.SerializerMethodField()
    profile_picture_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'major', 'grad_year',
            'status', 'shared_courses', 'profile_picture_url',
        ]
        read_only_fields = fields

    def get_status(self, obj):
        return UserSerializer.get_status(self, obj)

    def get_shared_courses(self, obj):
        return UserSerializer.get_shared_courses(self, obj)

    def get_profile_picture_url(self, obj):
        return UserSerializer.get_profile_picture_url(self, obj)


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=True, validators=[validate_password])
    password2 = serializers.CharField(write_only=True, required=True)
    # Required consent gate — the client must send True (agreement to the terms,
    # privacy policy and community guidelines).
    accepted_terms = serializers.BooleanField(required=True)
    # Optional: the invite code from an /invite/<code> link the new user arrived
    # through. When it resolves to a real user we auto-friend the two on create.
    invite_code = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = User
        fields = (
            'username', 'password', 'password2', 'email', 'university', 'major', 'grad_year',
            'profile_picture', 'accepted_terms', 'marketing_opt_in', 'invite_code',
        )
        extra_kwargs = {
            # Optional avatar chosen in sign-up step 2; upload-only like the profile edit flow.
            'profile_picture': {'write_only': True, 'required': False},
            'marketing_opt_in': {'required': False},
        }

    def validate_profile_picture(self, value):
        return validate_profile_picture_file(value)

    def validate_username(self, value):
        """Case-insensitive uniqueness at sign-up.

        Django's own constraint on AbstractUser.username is case-SENSITIVE, so
        without this "Admin" and "admin" both register happily. Login then
        resolves either spelling through canonical_username()/username__iexact,
        which returns the lowest-pk match — so whoever registered the variant
        first silently receives the other's login attempts. UserSerializer has
        enforced this on profile edits all along; sign-up was the gap.
        """
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError("username can't be blank.")
        # Reuse AbstractUser's format rules (allowed chars / length), matching
        # UserSerializer so the two entry points can't drift apart.
        for validator in User._meta.get_field('username').validators:
            validator(value)
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("that username is already taken.")
        return value

    def validate_email(self, value):
        """Case-insensitive uniqueness for the same reason as username.

        The model's unique=True gives DRF a case-sensitive UniqueValidator, so
        Admin@x.com and admin@x.com are two accounts as far as the DB is
        concerned while being one mailbox in reality — which would let an
        attacker sit on the reset flow for an address they don't control.
        """
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError("email can't be blank.")
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("an account with this email already exists.")
        return value

    def validate_accepted_terms(self, value):
        if value is not True:
            raise serializers.ValidationError(
                "You must accept the terms, privacy policy and community guidelines to sign up."
            )
        return value

    def validate(self, attrs):
        if attrs['password'] != attrs['password2']:
            raise serializers.ValidationError({"password": "Password fields didn't match."})
        return attrs

    def create(self, validated_data):
        validated_data.pop('password2')
        invite_code = (validated_data.pop('invite_code', '') or '').strip()
        user = User.objects.create_user(**validated_data)
        if invite_code:
            # Best-effort: a bad/expired code must never block sign-up.
            inviter = User.objects.filter(invite_code=invite_code).first()
            if inviter and inviter.id != user.id:
                for a, b in ((inviter, user), (user, inviter)):
                    Friend.objects.update_or_create(
                        user=a, friend=b, defaults={'status': Friend.ACCEPTED},
                    )
        return user


class PasswordResetConfirmSerializer(serializers.Serializer):
    new_password1 = serializers.CharField(write_only=True, required=True, validators=[validate_password])
    new_password2 = serializers.CharField(write_only=True, required=True)

    def validate(self, attrs):
        if attrs['new_password1'] != attrs['new_password2']:
            raise serializers.ValidationError({"new_password2": "The two password fields didn't match."})
        return attrs


class WeekSerializer(serializers.ModelSerializer):
    class Meta:
        model = Week
        fields = '__all__'
        read_only_fields = ['id', 'user']

    def validate_course(self, value):
        return validate_owned_course(self, value)

class ExamSerializer(serializers.ModelSerializer):
    class Meta:
        model = Exam
        fields = '__all__'
        # The LMS link/id are set only by the LMS sync (main/lms.py); the class
        # page renders lms_url as a link, so it must never be client-writable.
        read_only_fields = ['id', 'user', 'lms_external_id', 'lms_url']

    def validate_course(self, value):
        return validate_owned_course(self, value)

class AssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Assignment
        fields = '__all__'
        # The LMS link/id are set only by the LMS sync (main/lms.py); the class
        # page renders lms_url as a link, so it must never be client-writable.
        read_only_fields = ['id', 'user', 'lms_external_id', 'lms_url']

    def validate_course(self, value):
        return validate_owned_course(self, value)

class CourseSerializer(serializers.ModelSerializer):
    weeks = WeekSerializer(many=True, read_only=True)
    exams = ExamSerializer(many=True, read_only=True)
    assignments = AssignmentSerializer(many=True, read_only=True)
    child_courses = serializers.SerializerMethodField()
    
    class Meta:
        model = Course
        fields = '__all__'
        read_only_fields = ['id', 'user']

    def validate_parent_course(self, value):
        """Same ownership rule as the Week/Exam/Assignment `course` FK.

        `parent_course` is self-referential, so an unvalidated write lets an
        attacker graft their own course into a victim's parent/child tree,
        where CourseSerializer.get_child_courses renders it as the victim's
        own content.
        """
        value = validate_owned_course(self, value)
        # A course parented to itself is a cycle the child_courses walk would
        # happily recurse into; reject it here rather than at render time.
        if value is not None and self.instance is not None and value.pk == self.instance.pk:
            raise serializers.ValidationError("A course cannot be its own parent.")
        return value

    def get_child_courses(self, obj):
        return [
            {
                'id': child.id,
                'course_id': child.course_id,
                'course_name': child.course_name,
                'start_time': child.start_time.strftime("%H:%M") if child.start_time else None,
                'end_time': child.end_time.strftime("%H:%M") if child.end_time else None,
                'rep_date': child.rep_date,
                'classroom': child.classroom,
                'is_lab': child.is_lab
            }
            for child in obj.child_courses.all()
        ]

class FriendSerializer(serializers.ModelSerializer):
    friend_details = serializers.SerializerMethodField()
    
    class Meta:
        model = Friend
        fields = ['id', 'user', 'friend', 'friend_details', 'status']
        read_only_fields = ['id', 'user']

    def get_friend_details(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return None
        # The "friend" is the other user in the relationship
        other_user = obj.friend if obj.user == request.user else obj.user
        serializer = UserSerializer(other_user, context={'request': request})
        return serializer.data

class FriendRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = Friend
        fields = ['friend']

    def validate_friend(self, value):
        if value == self.context['request'].user:
            raise serializers.ValidationError("Cannot send request to yourself")
        return value


class SnapSerializer(serializers.ModelSerializer):
    uploader_username = serializers.CharField(source='uploader.username', read_only=True)
    uploader_profile_picture_url = serializers.SerializerMethodField()
    course_pk = serializers.IntegerField(source='course.id', read_only=True)
    course_code = serializers.CharField(source='course.course_id', read_only=True)
    course_name = serializers.CharField(source='course.course_name', read_only=True)
    media_url = serializers.SerializerMethodField()
    has_viewed = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    view_count = serializers.SerializerMethodField()

    class Meta:
        model = Snap
        fields = [
            'id', 'uploader', 'uploader_username', 'uploader_profile_picture_url',
            'course_pk', 'course_code', 'course_name',
            'media_url', 'media_type', 'caption',
            'visibility', 'has_viewed', 'is_mine',
            'view_count',
            'created_at', 'expires_at',
        ]
        read_only_fields = fields

    def get_uploader_profile_picture_url(self, obj):
        return _absolute_profile_picture_url(obj.uploader, self.context.get('request'))

    def get_media_url(self, obj):
        try:
            return obj.media_file.url
        except Exception:
            return None

    def get_has_viewed(self, obj):
        viewed = self.context.get('viewed_snap_ids') or set()
        return obj.id in viewed

    def get_is_mine(self, obj):
        request = self.context.get('request')
        return bool(request and request.user.is_authenticated and obj.uploader_id == request.user.id)

    def get_view_count(self, obj):
        counts = self.context.get('view_counts') or {}
        return int(counts.get(obj.id, 0))


class MessageSerializer(serializers.ModelSerializer):
    """One message row. `content` blanks out when soft-deleted so the
    frontend renders a `[message removed]` placeholder without leaking
    the original text (the column itself stays populated for future
    moderation use). `replied_snap` is the IG-style story-reply reference;
    once the snap is removed/expired/purged, the FK clears (SET_NULL) and
    the block becomes None — the frontend then renders a muted placeholder.
    `message_type` / `metadata` power study-invite rich cards."""
    sender_id = serializers.IntegerField(read_only=True)
    sender_username = serializers.CharField(source='sender.username', read_only=True)
    sender_profile_picture_url = serializers.SerializerMethodField()
    content = serializers.SerializerMethodField()
    metadata = serializers.SerializerMethodField()
    replied_snap = serializers.SerializerMethodField()
    reply_to = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ['id', 'room', 'sender_id', 'sender_username',
                  'sender_profile_picture_url', 'content',
                  'message_type', 'metadata',
                  'replied_snap', 'reply_to', 'is_removed', 'created_at']
        read_only_fields = fields

    def get_sender_profile_picture_url(self, obj):
        return _absolute_profile_picture_url(obj.sender, self.context.get('request'))

    def get_content(self, obj):
        return '' if obj.is_removed else obj.content

    def get_metadata(self, obj):
        # The event_card metadata blob is shared across all viewers, so the
        # requesting user's own RSVP isn't baked in. Inject it per-viewer from a
        # precomputed context map so the card renders "going ✓" after a reload
        # (without it the card always falls back to the default buttons).
        meta = obj.metadata or {}
        if obj.message_type == Message.MSG_EVENT_CARD:
            rsvp_map = self.context.get('my_rsvp_by_event_id')
            if rsvp_map is not None:
                return {**meta, 'my_rsvp_status': rsvp_map.get(meta.get('event_id'))}
        return meta

    def get_reply_to(self, obj):
        parent = obj.reply_to
        if not parent:
            return None
        # Soft-deleted parents still render as context, but content is blanked
        # to avoid leaking moderated text (mirrors get_content's behavior).
        preview = '' if parent.is_removed else (parent.content or '')[:80]
        return {
            "id": parent.id,
            "sender_username": parent.sender.username,
            "content_preview": preview,
            "is_removed": parent.is_removed,
        }

    def get_replied_snap(self, obj):
        snap = obj.replied_snap
        if not snap:
            # FK is null → either bare message or the snap row itself was hard-
            # deleted (only happens manually; soft-delete keeps the row). Either
            # way, render as a normal bubble.
            return None
        try:
            thumb = snap.media_file.url if snap.media_file else None
        except Exception:
            thumb = None
        caption = (snap.caption or '')[:80]
        return {
            "id": snap.id,
            "uploader_username": snap.uploader.username,
            "course_code": snap.course.course_id if snap.course_id else None,
            "media_type": snap.media_type,
            "thumbnail_url": thumb,
            "caption_preview": caption,
            "is_expired": (snap.media_file is None) or snap.is_removed,
            "is_removed": snap.is_removed,
        }


class ChatRoomListSerializer(serializers.ModelSerializer):
    """Inbox row. For DMs: flattens `other_user`. For groups: emits
    `name`, `member_count`, and a 3-avatar `members_preview`. `last_message`
    includes `sender_username` so the group inbox can show 'alice: hi'."""
    other_user = serializers.SerializerMethodField()
    name = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()
    members_preview = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()

    class Meta:
        model = ChatRoom
        fields = ['id', 'room_type', 'other_user', 'name', 'member_count',
                  'members_preview', 'last_message', 'unread_count',
                  'created_at']
        read_only_fields = fields

    def get_other_user(self, obj):
        if obj.room_type != ChatRoom.ROOM_DM:
            return None
        cache = self.context.get('other_user_by_room') or {}
        other = cache.get(obj.id)
        if not other:
            return None
        request = self.context.get('request')
        return {
            'id': other.id,
            'username': other.username,
            'profile_picture_url': _absolute_profile_picture_url(other, request),
            'last_seen': other.last_seen.isoformat() if other.last_seen else None,
        }

    def get_name(self, obj):
        return obj.name if obj.room_type == ChatRoom.ROOM_GROUP else None

    def _members(self, obj):
        cache = self.context.get('members_by_room') or {}
        return cache.get(obj.id, [])

    def get_member_count(self, obj):
        if obj.room_type != ChatRoom.ROOM_GROUP:
            return None
        return len(self._members(obj))

    def get_members_preview(self, obj):
        if obj.room_type != ChatRoom.ROOM_GROUP:
            return None
        request = self.context.get('request')
        # First 3 members; order is whatever the view passed in (joined order).
        return [
            {
                'id': u.id,
                'username': u.username,
                'profile_picture_url': _absolute_profile_picture_url(u, request),
            }
            for u in self._members(obj)[:3]
        ]

    def get_last_message(self, obj):
        last_by_room = self.context.get('last_message_by_room') or {}
        msg = last_by_room.get(obj.id)
        if not msg:
            return None
        return {
            'id': msg.id,
            'sender_id': msg.sender_id,
            'sender_username': msg.sender.username,
            'content': '' if msg.is_removed else msg.content,
            'is_removed': msg.is_removed,
            'created_at': msg.created_at.isoformat(),
        }

    def get_unread_count(self, obj):
        unread_by_room = self.context.get('unread_by_room') or {}
        return int(unread_by_room.get(obj.id, 0))


class ChatRoomDetailSerializer(serializers.ModelSerializer):
    """Room detail with the latest 50 messages (descending). For DMs:
    emits `other_user`. For groups: emits `name` + `members` + `is_admin`."""
    other_user = serializers.SerializerMethodField()
    name = serializers.SerializerMethodField()
    members = serializers.SerializerMethodField()
    is_admin = serializers.SerializerMethodField()
    messages = serializers.SerializerMethodField()

    class Meta:
        model = ChatRoom
        fields = ['id', 'room_type', 'other_user', 'name', 'members',
                  'is_admin', 'messages', 'created_at']
        read_only_fields = fields

    def get_other_user(self, obj):
        if obj.room_type != ChatRoom.ROOM_DM:
            return None
        request = self.context.get('request')
        if not request:
            return None
        me_id = request.user.id
        other = next((m.user for m in obj.members.all() if m.user_id != me_id), None)
        if not other:
            return None
        return {
            'id': other.id,
            'username': other.username,
            'profile_picture_url': _absolute_profile_picture_url(other, request),
            'last_seen': other.last_seen.isoformat() if other.last_seen else None,
        }

    def get_name(self, obj):
        return obj.name if obj.room_type == ChatRoom.ROOM_GROUP else None

    def get_members(self, obj):
        if obj.room_type != ChatRoom.ROOM_GROUP:
            return None
        request = self.context.get('request')
        return [{
            'id': m.user_id,
            'username': m.user.username,
            'profile_picture_url': _absolute_profile_picture_url(m.user, request),
            'is_admin': m.is_admin,
            'last_seen': m.user.last_seen.isoformat() if m.user.last_seen else None,
        } for m in obj.members.all()]

    def get_is_admin(self, obj):
        if obj.room_type != ChatRoom.ROOM_GROUP:
            return None
        request = self.context.get('request')
        if not request:
            return False
        return any(m.user_id == request.user.id and m.is_admin for m in obj.members.all())

    def get_messages(self, obj):
        msgs = self.context.get('initial_messages') or []
        return MessageSerializer(msgs, many=True, context=self.context).data


# ──────────────────────────────────────────────────────────────────────────────
# Moderation serializers
# `AiReportSerializer` exposes `report_document` (the user-facing assessment)
# but never `raw_response` or `reasoning` — those are admin/internal-only and
# stay behind the staff endpoints.
# ──────────────────────────────────────────────────────────────────────────────

class AiReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = AiReport
        fields = [
            'id', 'version', 'report_document',
            'violation_likelihood', 'violation_categories',
            'recommended_action', 'generated_at',
        ]
        read_only_fields = fields


class AppealSerializer(serializers.ModelSerializer):
    class Meta:
        model = Appeal
        fields = ['id', 'report', 'reason', 'status', 'created_at']
        read_only_fields = ['id', 'status', 'created_at']


class ReportSerializer(serializers.ModelSerializer):
    """Used by `/api/reports/my/` and `/api/reports/received/`. Both
    parties see the same `report_document` from each AiReport. The
    `appeal` block is exposed so the reported user knows whether
    they've already filed."""
    reporter_username = serializers.CharField(source='reporter.username', read_only=True)
    reported_username = serializers.CharField(source='reported_user.username', read_only=True)
    ai_reports = AiReportSerializer(many=True, read_only=True)
    appeal = AppealSerializer(read_only=True)
    can_appeal = serializers.SerializerMethodField()

    class Meta:
        model = Report
        fields = [
            'id', 'reporter', 'reporter_username',
            'reported_user', 'reported_username',
            'content_type', 'snap', 'chat_message',
            'template_reasons', 'free_text',
            'status', 'appeal_deadline',
            'ai_reports', 'appeal', 'can_appeal',
            'created_at', 'updated_at',
        ]
        read_only_fields = fields

    def get_can_appeal(self, obj):
        # The reported user can file an appeal exactly once, while the
        # report is still in 'ai_reported' and we're inside the deadline.
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        if request.user.id != obj.reported_user_id:
            return False
        if obj.status != Report.STATUS_AI_REPORTED:
            return False
        if not obj.appeal_deadline:
            return False
        from django.utils import timezone as _tz
        if _tz.now() >= obj.appeal_deadline:
            return False
        return not Appeal.objects.filter(report=obj).exists()


class ReportCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Report
        fields = ['content_type', 'snap', 'chat_message', 'template_reasons', 'free_text']

    def validate(self, attrs):
        ct = attrs.get('content_type')
        snap = attrs.get('snap')
        chat_message = attrs.get('chat_message')
        if ct == Report.CONTENT_SNAP:
            if not snap or chat_message:
                raise serializers.ValidationError("Snap report requires `snap` and no chat_message.")
        elif ct == Report.CONTENT_CHAT:
            if not chat_message or snap:
                raise serializers.ValidationError("Chat report requires `chat_message` and no snap.")
        else:
            raise serializers.ValidationError("content_type must be 'snap' or 'chat_message'.")
        reasons = attrs.get('template_reasons') or []
        if not isinstance(reasons, list):
            raise serializers.ValidationError("template_reasons must be a list.")
        return attrs


class AppealCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Appeal
        fields = ['report', 'reason']

    def validate_reason(self, value):
        v = (value or '').strip()
        if not v:
            raise serializers.ValidationError("Appeal reason is required.")
        if len(v) > 4000:
            raise serializers.ValidationError("Appeal reason must be ≤ 4000 chars.")
        return v


class UserBlockSerializer(serializers.ModelSerializer):
    blocked_username = serializers.CharField(source='blocked.username', read_only=True)
    blocked_profile_picture_url = serializers.SerializerMethodField()

    class Meta:
        model = UserBlock
        fields = ['id', 'blocked', 'blocked_username', 'blocked_profile_picture_url', 'reason', 'created_at']
        read_only_fields = fields

    def get_blocked_profile_picture_url(self, obj):
        return _absolute_profile_picture_url(obj.blocked, self.context.get('request'))


class FunctionRestrictionSerializer(serializers.ModelSerializer):
    class Meta:
        model = FunctionRestriction
        fields = [
            'id', 'restriction_type', 'offense_count',
            'expires_at', 'is_active', 'created_at',
        ]
        read_only_fields = fields


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationPreference
        fields = [
            'snaps_from_friends', 'class_is_live', 'weekly_recap',
            'quiet_hours_enabled', 'quiet_hours_start', 'quiet_hours_end',
            'updated_at',
        ]
        read_only_fields = ['updated_at']


class SnapGroupMemberSerializer(serializers.ModelSerializer):
    id = serializers.IntegerField(source='user.id', read_only=True)
    username = serializers.CharField(source='user.username', read_only=True)
    profile_picture_url = serializers.SerializerMethodField()
    major = serializers.CharField(source='user.major', read_only=True)
    grad_year = serializers.IntegerField(source='user.grad_year', read_only=True)

    class Meta:
        model = SnapGroupMember
        fields = ['id', 'username', 'profile_picture_url', 'major', 'grad_year', 'added_at']
        read_only_fields = fields

    def get_profile_picture_url(self, obj):
        return _absolute_profile_picture_url(obj.user, self.context.get('request'))


class SnapGroupSerializer(serializers.ModelSerializer):
    members = SnapGroupMemberSerializer(many=True, read_only=True)
    member_count = serializers.SerializerMethodField()

    class Meta:
        model = SnapGroup
        fields = ['id', 'name', 'chat_room_id', 'members', 'member_count', 'created_at', 'updated_at']
        read_only_fields = fields

    def get_member_count(self, obj):
        return len(obj.members.all())


def _absolute_profile_picture_url(user, request):
    if not user or not getattr(user, 'profile_picture', None):
        return None
    try:
        url = user.profile_picture.url
    except Exception:
        logger.warning("profile_picture.url failed for user_id=%s", getattr(user, 'id', None), exc_info=True)
        return None
    if request is not None:
        return request.build_absolute_uri(url)
    return url


class EventInviteSerializer(serializers.ModelSerializer):
    invitee_id = serializers.IntegerField(source='invitee.id', read_only=True)
    invitee_username = serializers.CharField(source='invitee.username', read_only=True)
    invitee_profile_picture_url = serializers.SerializerMethodField()

    class Meta:
        model = EventInvite
        fields = ['id', 'invitee_id', 'invitee_username', 'invitee_profile_picture_url', 'status', 'responded_at']
        read_only_fields = fields

    def get_invitee_profile_picture_url(self, obj):
        return _absolute_profile_picture_url(obj.invitee, self.context.get('request'))


class EventSerializer(serializers.ModelSerializer):
    creator_username = serializers.CharField(source='creator.username', read_only=True)
    creator_profile_picture_url = serializers.SerializerMethodField()
    is_mine = serializers.SerializerMethodField()
    my_invite_status = serializers.SerializerMethodField()
    my_invite_id = serializers.SerializerMethodField()
    invites = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
            'id', 'creator', 'creator_username', 'creator_profile_picture_url',
            'name', 'color', 'date', 'start_time', 'end_time', 'location',
            'is_repeating', 'repeat_days', 'visibility', 'allow_join_requests',
            'chat_room', 'is_mine', 'my_invite_status', 'my_invite_id', 'invites',
            'created_at', 'updated_at',
        ]
        read_only_fields = fields

    def get_creator_profile_picture_url(self, obj):
        return _absolute_profile_picture_url(obj.creator, self.context.get('request'))

    def _request_user(self):
        request = self.context.get('request')
        return getattr(request, 'user', None) if request else None

    def get_is_mine(self, obj):
        me = self._request_user()
        return bool(me and me.is_authenticated and obj.creator_id == me.id)

    def get_my_invite_status(self, obj):
        me = self._request_user()
        if not (me and me.is_authenticated):
            return None
        # Prefer prefetched invites map if the view passed one via context.
        precomputed = self.context.get('my_invite_status_by_event_id')
        if precomputed is not None:
            return precomputed.get(obj.id)
        invite = EventInvite.objects.filter(event=obj, invitee=me).only('status').first()
        return invite.status if invite else None

    def get_my_invite_id(self, obj):
        me = self._request_user()
        if not (me and me.is_authenticated):
            return None
        precomputed = self.context.get('my_invite_id_by_event_id')
        if precomputed is not None and obj.id in precomputed:
            return precomputed.get(obj.id)
        invite = EventInvite.objects.filter(event=obj, invitee=me).only('id').first()
        return invite.id if invite else None

    def get_invites(self, obj):
        me = self._request_user()
        if not (me and me.is_authenticated):
            return None
        invites_qs = obj.invites.select_related('invitee').all()
        return EventInviteSerializer(invites_qs, many=True, context=self.context).data


class EventCreateSerializer(serializers.ModelSerializer):
    invite_user_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        default=list,
        write_only=True,
    )
    create_chat = serializers.BooleanField(
        required=False,
        default=True,
        write_only=True,
    )

    class Meta:
        model = Event
        fields = [
            'id', 'name', 'color', 'date', 'start_time', 'end_time', 'location',
            'is_repeating', 'repeat_days', 'visibility', 'allow_join_requests',
            'invite_user_ids', 'create_chat',
        ]
        read_only_fields = ['id']

    # How far back an event may be dated. Not zero: a user creating an event at
    # 00:30 for "yesterday evening", or one whose device clock/timezone is a few
    # hours off, is doing something legitimate. A week is generous enough to
    # cover both while still rejecting the year-2020 dates the scheduling views
    # were never designed to render.
    MAX_BACKDATE_DAYS = 7

    def validate_date(self, value):
        from django.utils import timezone as _tz

        earliest = _tz.localdate() - timedelta(days=self.MAX_BACKDATE_DAYS)
        if value < earliest:
            raise serializers.ValidationError(
                f"Event date cannot be more than {self.MAX_BACKDATE_DAYS} days in the past."
            )
        return value

    def validate(self, attrs):
        if attrs['end_time'] <= attrs['start_time']:
            raise serializers.ValidationError({'end_time': 'end_time must be after start_time.'})

        is_repeating = attrs.get('is_repeating', False)
        repeat_days = (attrs.get('repeat_days') or '').strip()
        if is_repeating and not repeat_days:
            raise serializers.ValidationError({'repeat_days': 'repeat_days is required when is_repeating=True.'})
        if not is_repeating and repeat_days:
            raise serializers.ValidationError({'repeat_days': 'repeat_days must be empty when is_repeating=False.'})
        if repeat_days:
            valid = {'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'}
            tokens = [t.strip().upper() for t in repeat_days.split(',') if t.strip()]
            if not tokens or any(t not in valid for t in tokens):
                raise serializers.ValidationError({'repeat_days': 'Use comma-separated MON,TUE,WED,THU,FRI,SAT,SUN.'})
            # Normalize.
            attrs['repeat_days'] = ','.join(tokens)

        # De-dupe and drop creator from invitee list (creator is implicit).
        request = self.context.get('request')
        creator_id = getattr(getattr(request, 'user', None), 'id', None)
        ids = list({uid for uid in attrs.get('invite_user_ids', []) if uid != creator_id})
        attrs['invite_user_ids'] = ids
        return attrs


class BlogPostListSerializer(serializers.ModelSerializer):
    author_username = serializers.CharField(source='author.username', default=None, read_only=True)

    class Meta:
        model = BlogPost
        # updated_at feeds schema.org dateModified on the public post page; an
        # edited post that still advertises its original date looks stale to
        # crawlers and loses the freshness signal.
        fields = ['slug', 'title', 'excerpt', 'cover_image', 'author_username', 'published_at', 'updated_at']


class BlogPostDetailSerializer(BlogPostListSerializer):
    class Meta(BlogPostListSerializer.Meta):
        fields = BlogPostListSerializer.Meta.fields + ['content']


class AgentAccessTokenSerializer(serializers.ModelSerializer):
    """Metadata for the Settings list. `token_hash` is never exposed — the raw
    value is returned once by the mint endpoint and nowhere else."""

    class Meta:
        model = AgentAccessToken
        fields = ['id', 'name', 'scopes', 'created_at', 'last_used_at']
        read_only_fields = fields


class AgentCourseCreateSerializer(serializers.ModelSerializer):
    """Narrow course create for the agent bridge.

    Explicitly not CourseSerializer: that one is `fields = '__all__'` with only
    id/user read-only, which leaves `course_outline` (a FileField),
    `has_ai_content` and `parent_course` writable. `parent_course` in particular
    is an unvalidated FK, so a caller could parent a course to another user's
    row. Child sections here are parented to the course created in the same
    request and never to a caller-supplied id.
    """
    class Meta:
        model = Course
        fields = ['course_id', 'course_name', 'start_date', 'end_date',
                  'start_time', 'end_time', 'rep_date', 'classroom', 'is_lab']

    def validate_rep_date(self, value):
        # Accepts full day names too ("Monday,Wednesday"), because that is what
        # the add-course UI and the syllabus parser write — so it is also what
        # get_today_schedule hands back, and an agent echoing a day it just read
        # would otherwise be rejected. Stored normalized either way.
        from .availability import _DAY_ABBR, norm_day

        valid = set(_DAY_ABBR)
        tokens = [norm_day(t) for t in (value or '').split(',') if t.strip()]
        if not tokens or any(t not in valid for t in tokens):
            raise serializers.ValidationError('Use comma-separated MON,TUE,WED,THU,FRI,SAT,SUN.')
        return ','.join(tokens)

    def validate(self, attrs):
        if attrs['end_time'] <= attrs['start_time']:
            raise serializers.ValidationError({'end_time': 'end_time must be after start_time.'})
        if attrs['end_date'] < attrs['start_date']:
            raise serializers.ValidationError({'end_date': 'end_date must not be before start_date.'})
        return attrs