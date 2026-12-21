from datetime import datetime, timezone, timedelta
import unittest

from automation.soaring.check_snapshot import check


class SnapshotTest(unittest.TestCase):
    def setUp(self):
        self.init = datetime(2026, 12, 21, 0, tzinfo=timezone.utc)
        self.data = dict(format="ridgecast-wn3-v1", mode="profiles", init="2026-12-21T00:00:00Z",
                         sites={site: [dict(solar=500, dew=280, profile=[[1400, 1, 2, 284], [3000, 3, 4, 270]])]
                                for site in ("sb", "ojai", "pine")})

    def test_valid_without_object_metadata(self):
        self.assertEqual(check(self.data, self.init + timedelta(hours=10)), self.init)

    def test_wrong_mode_or_age(self):
        with self.assertRaisesRegex(ValueError, "surface-only"):
            check(dict(self.data, mode="surface"), self.init)
        with self.assertRaisesRegex(ValueError, "24 hours"):
            check(self.data, self.init + timedelta(hours=24))

    def test_missing_launch(self):
        self.data["sites"].pop("pine")
        with self.assertRaisesRegex(ValueError, "pine"):
            check(self.data, self.init)
