import unittest
from unittest.mock import patch

import weekrecepten as week


class Weekaanbod(unittest.TestCase):
    def test_week_size(self):
        old = {"week": "2020-01-06", "recipes": [{"title": "Oud"}]}
        for count in (0, 1, 4, 5, 11):
            with self.subTest(count=count), patch.object(week, "previous_feed", return_value=old), \
                 patch.object(week, "SOURCES", ["test"]), \
                 patch.object(week, "discover", return_value=[(str(i), str(i)) for i in range(count)]), \
                 patch.object(week, "recipe_info", side_effect=lambda url, title: dict(id=url, title=title, time=10)), \
                 patch.object(week, "complete", side_effect=lambda item: item):
                feed = week.generate()
                self.assertEqual([r["title"] for r in feed["recipes"]], [str(i) for i in range(min(count, 5))])
                week.previous_feed.return_value = feed
                week.discover.return_value = []
                self.assertEqual(week.generate()["recipes"], feed["recipes"])
