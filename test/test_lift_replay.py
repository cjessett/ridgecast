import datetime
import unittest
from unittest.mock import patch
import sys
from pathlib import Path
import json
import subprocess

try:
    from test_weathernext import fixture
    sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
    import lift_replay as replay
    import xarray
except ImportError:
    replay = None


@unittest.skipUnless(replay, "Install WeatherNext dependencies")
class ReplayTest(unittest.TestCase):
    def test_noon_profile(self):
        surface, air = fixture(), fixture(True)
        for ds in (surface,air):
            ds["is_processed"][:] = True
        row = replay.archive_row(surface,air,datetime.date(2026,12,20),[250,800,900])
        self.assertEqual(row['depth'],800)
        self.assertEqual(row['solar'],500)
        self.assertEqual(len(row['profile']),6)
        result = json.loads(subprocess.check_output(['node','scripts/lift_replay.mjs'],
                            input=json.dumps([row]).encode(),cwd=replay.ROOT))[0]
        self.assertEqual(result['hrrrDepth'],800)
        self.assertGreater(result['hybridStrength'],0)
        self.assertIsNotNone(result['wnTop'])

    def test_local_times(self):
        with patch.object(replay.requests,'get') as get:
            a = replay.np.arange(1,49,dtype='<f2')[:,None,None]
            get.return_value.content = replay.numcodecs.Blosc().encode(a.repeat(150,1).repeat(150,2))
            self.assertEqual(replay.hrrr(datetime.date(2026,12,6)),[5,8,11])
            self.assertEqual(replay.hrrr(datetime.date(2026,7,6)),[4,7,10])

    def test_auc(self):
        self.assertEqual(replay.auc([1,2,2,3],replay.np.array([False,False,True,True])),.875)
