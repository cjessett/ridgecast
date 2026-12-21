import json
import sys
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

try:
    import xarray
    import zarr
except ImportError:
    xarray = None
else:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
    from automation import job
    from test_weathernext import fixture, ExportTest as Fixtures
    NOW = Fixtures.now
    del Fixtures


@unittest.skipIf(xarray is None, 'Install WeatherNext dependencies')
class AutomationTest(unittest.TestCase):
    def setUp(self):
        self.session = Mock()
        self.session.get.return_value.status_code = 404

    def refresh(self, project=None):
        return job.refresh(self.session, 'provider', 'private-bucket', project, NOW)

    @patch.object(job.wn if xarray else Mock(), 'open_group')
    def test_surface_creation(self, read):
        read.return_value = fixture()
        self.refresh()
        read.assert_called_once_with('provider')
        upload = self.session.post.call_args.kwargs
        self.assertEqual(upload['params']['ifGenerationMatch'], '0')
        self.assertIn(b'"mode":"surface"',upload['data'])
        self.assertNotIn(b'"profile":',upload['data'])

    @patch.object(job.wn if xarray else Mock(), 'open_group')
    def test_profiles_and_deduplication(self, read):
        self.session.get.return_value.status_code = 200
        self.session.get.return_value.json.return_value = {'generation':'78'}
        read.side_effect = [fixture(),fixture(True),fixture()]
        self.refresh('test-project')
        upload = self.session.post.call_args.kwargs
        self.assertEqual(upload['params']['ifGenerationMatch'],'78')
        self.assertIn(b'"profile":',upload['data'])
        meta = json.loads(upload['data'].split(b'\r\n')[3])
        self.session.get.return_value.json.return_value = dict(meta,generation='79')
        self.assertEqual(self.refresh('test-project'),'Already current')
        self.assertEqual(read.call_count,3)
        self.session.post.assert_called_once()

    @patch.object(job.wn if xarray else Mock(), 'open_group')
    def test_cached_profiles_gain_solar_without_billed_reads(self, read):
        saved = job.wn.extract(fixture(),fixture(True),now=NOW)
        for rows in saved['sites'].values():
            for row in rows:
                row.pop('solar',None)
        read.return_value = fixture()
        self.session.get.return_value.status_code = 200
        self.session.get.return_value.json.side_effect = [
            dict(generation='42',metadata=dict(mode='profiles',init=saved['init'])),saved]
        self.refresh('test-project')
        read.assert_called_once_with('provider')
        self.assertIn(b'"solar":500.0',self.session.post.call_args.kwargs['data'])

    @patch.object(job.wn if xarray else Mock(), 'open_group')
    def test_missing_profile_does_not_publish(self, read):
        upper = fixture(True)
        upper['is_processed'][:]=False
        read.side_effect = [fixture(), upper]
        with self.assertRaises(ValueError):
            self.refresh('test-project')
        self.session.post.assert_not_called()

    def test_reader_grant_is_separate_and_read_only(self):
        from tempfile import NamedTemporaryFile
        worker = object()
        self.assertIs(job.source_credentials(worker, None), worker)
        with NamedTemporaryFile(mode='w') as f:
            json.dump(dict(type="authorized_user",client_id="example",client_secret="dummy",
                           refresh_token="fixture"),f)
            f.flush()
            reader = job.source_credentials(worker, f.name)
            self.assertIsNot(reader, worker)
            self.assertEqual(reader.scopes,["https://www.googleapis.com/auth/devstorage.read_only"])
