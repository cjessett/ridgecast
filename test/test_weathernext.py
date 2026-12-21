"""Local WeatherNext exporter tests. No Google account or remote reads."""
from datetime import datetime, timezone
import json
from pathlib import Path
import tempfile
import unittest
import warnings
from unittest.mock import patch

try:
    import numpy as np
    import xarray as xr
    import zarr
except ImportError:
    xr = None
else:
    from scripts import weathernext as wn


def fixture(air=False):
    init = np.array(["2026-12-20T06", "2026-12-20T07", "2026-12-20T12"], dtype="datetime64[h]")
    leads = np.arange(1, 193)
    dims = dict(init_time=init, lead_time=leads.astype("timedelta64[h]"),
                lat=[34.4, 34.5, 34.6], lon=[240.25, 240.75])
    if air:
        dims.update(level=[500, 600, 700, 850, 925, 1000], sample=np.arange(64))
    shape = tuple(map(len, dims.values()))
    ds = xr.Dataset(coords=dims)
    ds["is_processed"] = ("init_time", [True, True, False])
    ds["max_lead_hours"] = ("init_time", np.array([360, 48, 360], dtype="timedelta64[h]"))
    def assign(field, val):
        ds[field] = (tuple(dims), np.broadcast_to(np.asarray(val, dtype="float32"), shape))
    if air:
        assign("geopotential", np.asarray([5500,4100,3000,1500,750,80])[:,None]*9.80665)
        assign("specific_humidity", .004)
        assign("temperature", np.asarray([255,265,275,287,292,297])[:,None])
        assign("u_component_of_wind", np.where(leads%6==0,leads/6,np.nan)[None,:,None,None,None,None])
        assign("v_component_of_wind", np.arange(64)-31.5)
    else:
        assign("wind_speed_10m_mean", 4)
        assign("wind_direction_10m_mean", 200)
        assign("temperature_2m_mean", [[295,296],[292,294],[285,286]])
        assign("surface_solar_radiation_downwards_1hr_mean", 1800000)
        assign("total_sky_direct_solar_radiation_at_surface_1hr_mean", 1080000)
        assign("dewpoint_temperature_2m_mean", 278)
    return ds


@unittest.skipIf(xr is None, "Install the WeatherNext dependencies for offline exporter tests")
class ExportTest(unittest.TestCase):
    now = datetime(2026,12,20,16,tzinfo=timezone.utc)

    def test_billing_opt_in(self):
        with tempfile.TemporaryDirectory() as folder, patch('obstore.auth.google.GoogleCredentialProvider') as auth, \
                patch.object(wn, 'open_group') as read, patch.object(wn, 'extract', return_value={'mode':'test','init':'test'}):
            out = Path(folder) / 'test.json'
            wn.export(out)
            read.assert_called_once_with(auth.return_value)
            read.reset_mock()
            with self.assertRaises(ValueError):
                wn.export(out, 'invalid project')
            read.assert_not_called()
            wn.export(out, 'test-project-123')
            self.assertEqual(read.call_count, 2)
            read.assert_called_with(auth.return_value, 'test-project-123')

    def test_surface(self):
        result = wn.extract(fixture(),now=self.now)
        self.assertEqual(result["init"], "2026-12-20T06:00:00Z")
        self.assertEqual(result["mode"],"surface")
        sb = result["sites"]["sb"]
        self.assertEqual(len(sb),21)
        self.assertEqual([r["time"][11:13] for r in sb[:3]], ["17","20","23"])
        self.assertEqual((sb[0]["temp"],sb[0]["townTemp"]),(292,295))
        self.assertNotIn("profile",sb[0])
        with self.assertRaises(ValueError):
            wn.extract(fixture(),now=datetime(2026,12,22,tzinfo=timezone.utc))

    def test_profiles(self):
        result = wn.extract(fixture(),fixture(True),now=self.now)
        first = result["sites"]["sb"][0]
        self.assertEqual(first["solar"],500)
        self.assertEqual(first["humidity"][0],[1000,.004])
        self.assertEqual(first["direct"],300)
        self.assertAlmostEqual(first["profile"][0][1],11/6,places=4)
        self.assertAlmostEqual(first["profile"][0][2],0)
        self.assertAlmostEqual(first["profile"][0][0],80,places=2)
        self.assertIn("low",result["sites"]["pine"][0])
        self.assertNotIn("low",result["sites"]["ojai"][0])
        json.dumps(result,allow_nan=False)

    def test_zarr_roundtrip(self):
        with tempfile.TemporaryDirectory() as folder, warnings.catch_warnings():
            warnings.simplefilter("ignore")
            for group,ds in (("res_0p1",fixture()),("res_0p25",fixture(True))):
                ds.to_zarr(folder,group=group,mode="a",zarr_format=3,consolidated=True)
            datasets=[xr.open_zarr(folder,group=g,chunks=None,consolidated=True,decode_timedelta=True)
                      for g in ("res_0p1","res_0p25")]
            self.assertEqual(wn.extract(*datasets,now=self.now)["mode"],"profiles")

    def test_empty_upper_cycle(self):
        air=fixture(True)
        air["is_processed"][:]=False
        with self.assertRaises(ValueError):
            wn.extract(fixture(), air, self.now)


class NotebookTest(unittest.TestCase):
    def test_exporter_matches_and_paid_reads_default_off(self):
        root = Path(__file__).resolve().parents[1]
        script = (root / 'scripts/weathernext.py').read_text()
        cells = json.loads((root / 'weathernext.ipynb').read_text())['cells']
        self.assertEqual(''.join(cells[3]['source']).strip(),script.split('if __name__ ==')[0].strip())
        self.assertIn('include_profiles = False', ''.join(cells[1]['source']))
        self.assertIn('if include_profiles else ""', ''.join(cells[-1]['source']))
        self.assertFalse(any(c.get('outputs') for c in cells))
