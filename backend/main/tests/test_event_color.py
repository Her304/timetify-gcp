"""Event colours: stored per event, validated against the offered palette,
editable, carried through the agent tool, and never leaked on a redacted
busy-block."""

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from main.mcp.auth import Principal
from main.mcp.tools import REGISTRY
from main.models import ChatRoom, ChatRoomMember, Event, Message
from main.views import _redact_event_payload

User = get_user_model()

# A weekday far enough ahead that no "can't date an event in the past" rule
# trips, and nothing else is on the calendar.
DATE = '2030-03-12'


class EventColorApiTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='amara', email='amara@example.com',
                                             password='pw-123456789', grad_year=2028)
        self.api = APIClient()
        self.api.force_authenticate(self.user)

    def create(self, **extra):
        body = {'name': 'Chess club', 'date': DATE, 'start_time': '18:00', 'end_time': '19:00',
                'create_chat': False, **extra}
        return self.api.post(reverse('event-list-create'), body, format='json')

    def test_defaults_to_cobalt(self):
        res = self.create()
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()['color'], 'cobalt')
        self.assertEqual(Event.objects.get().color, 'cobalt')

    def test_saves_an_offered_colour(self):
        res = self.create(color='plum')
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.json()['color'], 'plum')

    def test_rejects_a_reserved_or_unknown_colour(self):
        # Exam red / due teal / shared marigold are the app's own signals.
        for bad in ('exam', 'marigold', 'red', '#FF0000'):
            res = self.create(color=bad)
            self.assertEqual(res.status_code, 400, bad)
            self.assertIn('color', res.json())
        self.assertFalse(Event.objects.exists())

    def test_creator_can_change_the_colour_without_touching_the_rest(self):
        evt_id = self.create(color='moss').json()['id']
        res = self.api.patch(reverse('event-detail', args=[evt_id]), {'color': 'brass'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        evt = Event.objects.get(pk=evt_id)
        self.assertEqual(evt.color, 'brass')
        self.assertEqual(evt.name, 'Chess club')

    def test_editing_other_fields_keeps_the_colour(self):
        evt_id = self.create(color='berry').json()['id']
        res = self.api.patch(reverse('event-detail', args=[evt_id]), {'location': 'Library'}, format='json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(Event.objects.get(pk=evt_id).color, 'berry')

    def test_chat_event_card_carries_the_colour(self):
        room = ChatRoom.objects.create(room_type=ChatRoom.ROOM_GROUP, name='Chess', created_by=self.user)
        ChatRoomMember.objects.create(room=room, user=self.user, is_admin=True)
        res = self.create(color='plum', source_chat_room_id=room.pk)
        self.assertEqual(res.status_code, 201, res.content)
        card = Message.objects.get(room=room, message_type=Message.MSG_EVENT_CARD)
        self.assertEqual(card.metadata['color'], 'plum')

    def test_redacted_busy_block_carries_no_colour(self):
        evt = Event.objects.create(creator=self.user, name='Therapy', color='graphite', date=DATE,
                                   start_time='09:00', end_time='10:00')
        evt.refresh_from_db()  # real date/time objects, as views see them
        payload = _redact_event_payload(evt, None)
        self.assertNotIn('color', payload)
        self.assertIsNone(payload['name'])


class EventColorAgentToolTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='kofi', email='kofi@example.com',
                                             password='pw-123456789', grad_year=2028)
        tool = REGISTRY['create_event']
        self.tool = tool
        self.principal = Principal(user=self.user, scopes=frozenset({tool.scope}),
                                   credential_id='test', credential_kind='token')

    def call(self, **args):
        base = {'name': 'Shift', 'date': DATE, 'start_time': '12:00', 'end_time': '16:00'}
        return self.tool.handler(self.principal, {**base, **args})

    def test_preview_and_create_carry_the_colour(self):
        preview = self.call(color='brass')
        self.assertEqual(preview['status'], 'preview')
        self.assertEqual(preview['preview']['color'], 'brass')
        done = self.call(color='brass', confirmation_token=preview['confirmation_token'])
        self.assertEqual(done['status'], 'created')
        self.assertEqual(done['event']['color'], 'brass')
        self.assertEqual(Event.objects.get().color, 'brass')

    def test_colour_is_bound_to_the_confirmation(self):
        # The token covers what the user saw: confirming with a different
        # colour than the preview must not save.
        preview = self.call(color='moss')
        with self.assertRaises(Exception):
            self.call(color='berry', confirmation_token=preview['confirmation_token'])
        self.assertFalse(Event.objects.exists())

    def test_defaults_to_cobalt(self):
        preview = self.call()
        self.assertEqual(preview['preview']['color'], 'cobalt')

    def test_schema_offers_only_the_palette(self):
        enum = self.tool.input_schema['properties']['color']['enum']
        self.assertEqual(enum, ['cobalt', 'plum', 'berry', 'moss', 'brass', 'graphite'])
        self.assertEqual(enum, [k for k, _ in Event.COLOR_CHOICES])
