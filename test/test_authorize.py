"""Exercise real desktop OAuth URL generation and loopback with a fake token response."""
import json
import threading
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import ProxyHandler, build_opener

try:
    from automation import authorize
    from requests import Response
except ImportError:
    authorize = None


@unittest.skipIf(authorize is None, "Install google-auth-oauthlib for desktop tests")
class DesktopTest(unittest.TestCase):
    def test_loopback(self):
        seen = {}
        def browser(url, **kwargs):
            query = parse_qs(urlparse(url).query)
            seen.update(query)
            target = query['redirect_uri'][0] + '?' + urlencode(dict(state=query['state'][0], code='example'))
            threading.Thread(target=build_opener(ProxyHandler({})).open, args=(target,), daemon=True).start()
            return True

        def exchange(req, **kwargs):
            seen['exchange'] = req.url
            reply = Response()
            reply.request = req
            reply.status_code = 200
            reply._content = json.dumps(dict(access_token="temporary",refresh_token="offline",
                token_type="Bearer",expires_in=3600,scope=authorize.SCOPE)).encode()
            return reply

        with TemporaryDirectory() as directory, patch('webbrowser.get') as driver, \
                patch('requests.sessions.Session.send', side_effect=exchange), \
                patch('subprocess.run') as upload:
            client = Path(directory) / "client.json"
            client.write_text(json.dumps(dict(installed=dict(
                client_id="example.apps.googleusercontent.com",client_secret="fixture"))))
            driver.return_value.open.side_effect = browser
            authorize.authorize(client, 'test-project')
            self.assertEqual(seen['scope'],[authorize.SCOPE])
            self.assertEqual(seen['code_challenge_method'],['S256'])
            self.assertEqual(seen['exchange'],'https://oauth2.googleapis.com/token')
            self.assertEqual(seen['access_type'],['offline'])
            self.assertIn('--data-file=-',upload.call_args.args[0])
            body = json.loads(upload.call_args.kwargs['input'])
            self.assertEqual(body['refresh_token'],'offline')
            self.assertNotIn('access_token',body)

    def test_extra_scope_aborts(self):
        with TemporaryDirectory() as directory, patch.object(authorize,'InstalledAppFlow') as factory, \
                patch('subprocess.run') as upload:
            client = Path(directory) / "client.json"
            client.write_text(json.dumps(dict(installed=dict(
                client_id="example.apps.googleusercontent.com",client_secret="fixture"))))
            factory.from_client_config.return_value.oauth2session.token = dict(
                scope=[authorize.SCOPE,'extra'], refresh_token='fake')
            with self.assertRaises(SystemExit):
                authorize.authorize(client,'test-project')
            upload.assert_not_called()
