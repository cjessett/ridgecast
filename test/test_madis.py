import datetime as dt
import unittest
from scripts.madis import parse, UTC

class Stations(unittest.TestCase):
    def test_observation(self):
        now = dt.datetime(2026,12,18,6,50,tzinfo=UTC)
        def sample(k,v,time='06:40',quality='S'):
            return f'<record shef_id="783SE" var="V-{k}" data_value="{v}" ObTime="2026-12-18T{time}" QCD="{quality}"/>'
        xml = '<mesonet>'+sample('FF',4)+sample('DD',87)+sample('T',283.15)+sample('FFGUST',6)+'</mesonet>'
        row = parse(xml,'783SE',now)
        self.assertAlmostEqual(row['speed'],8.947744)
        self.assertAlmostEqual(row['temp'],50)
        self.assertEqual(row['deg'],87)
        self.assertAlmostEqual(row['gust'],13.421616)
        self.assertIsNone(parse(xml,'421SE',now))
        self.assertIsNone(parse(xml,'783SE',now+dt.timedelta(hours=4)))
        self.assertIsNone(parse(xml.replace('QCD="S"','QCD="X"'),'783SE',now))
        self.assertIsNone(parse(xml.replace(sample('DD',87),sample('DD',87,'06:30')),'783SE',now))
