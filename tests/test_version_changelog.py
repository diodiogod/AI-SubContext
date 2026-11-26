from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from scripts.version_utils import VersionManager


class VersionChangelogTests(unittest.TestCase):
    def test_preserves_authored_categories_order_and_grouping(self) -> None:
        notes = (
            "### Fixed\n\n"
            "- Improve recovery after an interrupted job.\n"
            "  - Keep saved subtitle text.\n\n"
            "### Added\n\n"
            "- Show saved visual cues."
        )

        preview = VersionManager().preview_changelog_entry("0.4.1", notes)

        self.assertTrue(preview.startswith("## [0.4.1] - "))
        self.assertEqual(preview.split("\n\n", 1)[1], notes + "\n")

    def test_inserts_a_blank_line_before_the_previous_release(self) -> None:
        previous = "## [0.4.0] - 2026-09-12\n\n### Added\n\n- Previous entry.\n"
        with TemporaryDirectory() as directory:
            changelog = Path(directory) / "CHANGELOG.md"
            changelog.write_text("# Changelog\n\n" + previous, encoding="utf-8")
            manager = VersionManager(directory)

            self.assertTrue(manager.add_changelog_entry("0.4.1", "### Fixed\n\n- Keep cue edits."))

            self.assertIn("- Keep cue edits.\n\n" + previous, changelog.read_text(encoding="utf-8"))

    def test_unstructured_descriptions_still_get_categorized(self) -> None:
        preview = VersionManager().preview_changelog_entry(
            "0.4.1", "Show saved visual cues.\n\n- Fix cue alignment."
        )

        self.assertIn("### Added\n\n- Show saved visual cues.", preview)
        self.assertIn("### Fixed\n\n- Fix cue alignment.", preview)
