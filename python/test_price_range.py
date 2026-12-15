"""Checks for event windows, using synthetic daily bars."""
import unittest
from event_analysis import price_range


class RangeTests(unittest.TestCase):
    def setUp(self):
        self.days = [1, 2, 5, 6, 7, 8]
        self.prices = {1: (80, 300, 10, 100, 9), 2: (100, 125, 96, 111, 9),
                       5: (110, 115, 75, 80, 9), 6: (80, 95, 80, 91, 9),
                       7: (92, 110, 89, 99, 9), 8: (99, 105, 98, 100, 9)}

    def test_entry_and_extremes(self):
        self.assertEqual(price_range(1, 5, self.days, self.prices), [25, -25, 0])
        self.assertAlmostEqual(price_range(1, 1, self.days, self.prices)[2], 11)
        self.assertAlmostEqual(price_range(3, 1, self.days, self.prices)[0], 100 * (115/110 - 1))

    def test_incomplete_or_broken(self):
        self.assertIsNone(price_range(2, 5, self.days, self.prices))
        for bar in [None, (99, 98, 91, 100, 9), (99, 104, 95, 100, 8)]:
            self.prices[8] = bar
            self.assertIsNone(price_range(1, 5, self.days, self.prices))

    def test_index(self):
        bars = {d: v[:4] for d, v in self.prices.items()}
        self.assertEqual(price_range(1, 5, self.days, bars, stock=False), [25, -25, 0])
