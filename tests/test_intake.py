"""Regression checks for omitted chat asks and delivery without current intake."""
import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

SPEC = importlib.util.spec_from_file_location("intake", Path(__file__).resolve().parents[1] / "scripts/intake.py")
intake = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(intake)
BODY = "## Outcome\nResume learning.\nReadiness: Draft\n"
URL = "https://github.com/nissan/reddi-decoder/issues/19"


def fixture():
    asks = [{"id": str(i), "summary": text} for i, text in enumerate(("Persona testing", "Account sign-in", "AI allocation", "Meta lesson"))]
    return {"schemaVersion": 1, "repository": "nissan/reddi-decoder", "receipts": [{
        "id": "request-1", "source": "Owner's four-part request (sanitized summary)", "asks": asks,
        "mappings": [{"ask": a["id"], "disposition": "issue", "issue": URL,
                      "body_sha256": hashlib.sha256(BODY.encode()).hexdigest()} for a in asks],
        "state": "working", "owner": "test builder", "active_issue": URL,
        "owned_paths": ["src/**", "planning/intake.json"]}]}


class IntakeTests(unittest.TestCase):
    def test_all_four_asks_can_reuse_existing_outcome(self):
        self.assertEqual(len(intake.check_change(fixture(), None, ["src/app.js"])), 1)

    def test_each_of_four_omitted_mappings_fails(self):
        for i in range(4):
            with self.subTest(omitted=i):
                data = fixture()
                data["receipts"][0]["mappings"].pop(i)
                with self.assertRaisesRegex(ValueError, "each ask"):
                    intake.validate(data)

    def test_duplicate_and_unknown_mapping_fail(self):
        for unknown in (False, True):
            data = fixture()
            m = copy.deepcopy(data["receipts"][0]["mappings"][0])
            if unknown:
                m["ask"] = "not-in-request"
            data["receipts"][0]["mappings"].append(m)
            with self.assertRaises(ValueError):
                intake.validate(data)

    def test_missing_receipt_fails(self):
        data = fixture()
        data["receipts"] = []
        with self.assertRaisesRegex(ValueError, "no intake"):
            intake.validate(data)

    def test_old_receipt_cannot_cover_new_delivery(self):
        data = fixture()
        with self.assertRaisesRegex(ValueError, "no new intake"):
            intake.check_change(data, data, ["src/new.js"])

    def test_history_cannot_be_rewritten_or_removed(self):
        old = fixture()
        for change in ("rewrite", "delete"):
            data = copy.deepcopy(old)
            extra = copy.deepcopy(old["receipts"][0])
            extra["id"] = "request-2"
            data["receipts"].append(extra)
            if change == "rewrite":
                data["receipts"][0]["asks"][0]["summary"] = "Reframed history"
            else:
                data["receipts"].pop(0)
            with self.assertRaisesRegex(ValueError, "historical"):
                intake.check_change(data, old, ["src/a.js"])

    def test_append_scope_amendment_passes(self):
        old = fixture()
        data = copy.deepcopy(old)
        extra = copy.deepcopy(old["receipts"][0])
        extra["id"] = "request-2"
        extra["owned_paths"] += ["docs/**"]
        data["receipts"].append(extra)
        intake.check_change(data, old, ["docs/flow.md"])

    def test_out_of_scope_file_and_broad_ownership_fail(self):
        with self.assertRaisesRegex(ValueError, "outside"):
            intake.check_change(fixture(), None, ["billing/settings.json"])
        for pattern in ("**", "*", "../elsewhere", "/absolute"):
            data = fixture()
            data["receipts"][0]["owned_paths"] = [pattern]
            with self.assertRaises(ValueError):
                intake.validate(data)

    def test_pending_capture_allowed_but_cannot_back_implementation(self):
        data = fixture()
        r = data["receipts"][0]
        r["mappings"] = [{"ask": a["id"], "disposition": "needs-clarification", "reason": "GitHub unavailable; preserve request and retry when restored"} for a in r["asks"]]
        r["state"] = "captured"
        intake.validate(data)
        with self.assertRaisesRegex(ValueError, "no working"):
            intake.check_change(data, None, ["src/app.js"])
        r["state"] = "working"
        with self.assertRaisesRegex(ValueError, "mapped"):
            intake.validate(data)

    def test_informational_disposition_requires_explanation(self):
        data = fixture()
        m = data["receipts"][0]["mappings"][0]
        m.update(disposition="informational", reason="Status question; no new work requested")
        intake.validate(data)
        del m["reason"]
        with self.assertRaisesRegex(ValueError, "reason"):
            intake.validate(data)

    def test_a_delivery_state_is_refused_with_where_delivery_is_recorded(self):
        # RBW #158 S1: the refusal names the allowed values and where delivery goes instead.
        for state in ("done", "delivered", None):
            data = fixture()
            data["receipts"][0]["state"] = state
            with self.subTest(state=state), self.assertRaises(ValueError) as refused:
                intake.validate(data)
            message = str(refused.exception)
            self.assertIn("captured or working", message)
            self.assertIn("records intake, not delivery", message)
            self.assertIn("Status line and closing comment", message)
            self.assertIn("never edit a merged receipt", message)

    def test_marking_a_merged_receipt_done_is_still_a_history_rewrite(self):
        # #158 S3: a merged receipt is never rewritten, whatever its state says.
        old = fixture()
        new = copy.deepcopy(old)
        new["receipts"][0]["state"] = "captured"
        new["receipts"].append(dict(copy.deepcopy(old["receipts"][0]), id="request-2"))
        with self.assertRaisesRegex(ValueError, "historical receipts changed"):
            intake.check_change(new, old, ["src/app.js"])

    def test_a_records_only_change_mapped_to_the_closed_outcome_it_describes_passes(self):
        # #158 S4/S5: a retrospective maps with disposition issue to the (closed) outcome it is about.
        old = fixture()
        new = copy.deepcopy(old)
        closed = "https://github.com/nissan/reddi-decoder/issues/3"
        body = "## Outcome\nDemo video.\nReadiness: Done\n"
        new["receipts"].append({
            "id": "retro", "source": "Owner asked for the deed retrospective",
            "asks": [{"id": "retro", "summary": "Write the retrospective"}],
            "mappings": [{"ask": "retro", "disposition": "issue", "issue": closed,
                          "body_sha256": hashlib.sha256(body.encode()).hexdigest()}],
            "state": "working", "owner": "test builder", "active_issue": closed,
            "owned_paths": ["docs/evidence/deed-07-retrospective.md", "planning/intake.json"]})
        changed = ["docs/evidence/deed-07-retrospective.md", "planning/intake.json"]
        receipts = intake.check_change(new, old, changed)
        fetch = lambda repo, number: {"number": 3, "html_url": closed, "body": body, "state": "closed"}
        self.assertEqual(intake.verify_live(new["repository"], receipts, fetch), 1)

    def test_a_records_only_change_mapped_another_way_names_the_expected_disposition(self):
        # #158 S5: mapped as informational (no issue), the failure says which disposition to use.
        old = fixture()
        new = copy.deepcopy(old)
        new["receipts"].append({
            "id": "retro", "source": "Owner asked for the deed retrospective",
            "asks": [{"id": "retro", "summary": "Write the retrospective"}],
            "mappings": [{"ask": "retro", "disposition": "informational", "reason": "records only"}],
            "state": "captured"})
        with self.assertRaises(ValueError) as refused:
            intake.check_change(new, old, ["docs/evidence/deed-07-retrospective.md"])
        self.assertIn('disposition "issue"', str(refused.exception))
        self.assertIn("even if that issue is closed", str(refused.exception))
        new["receipts"][-1].update(state="working", owner="b", active_issue=URL, owned_paths=["docs/**"])
        with self.assertRaises(ValueError) as refused:
            intake.validate(new)
        self.assertIn('disposition "issue"', str(refused.exception))

    def test_wrong_repo_pull_or_host_url_rejected(self):
        for url in (URL.replace("issues", "pull"), URL.replace("github.com", "evil.test"), URL.replace("reddi-decoder", "other"), URL + "?token=x"):
            data = fixture()
            data["receipts"][0]["mappings"][0]["issue"] = url
            with self.assertRaises(ValueError):
                intake.validate(data)

    def test_live_readback_deduplicates_and_checks_current_contract(self):
        data = fixture()
        calls = []
        def fetch(repo, number):
            calls.append((repo, number))
            return {"number": 19, "html_url": URL, "body": BODY}
        self.assertEqual(intake.verify_live(data["repository"], data["receipts"], fetch), 1)
        self.assertEqual(len(calls), 1)
        for bad in ({"number": 19, "html_url": URL, "body": BODY + "changed"},
                    {"number": 19, "html_url": URL, "body": BODY, "pull_request": {}},
                    {"number": 20, "html_url": URL, "body": BODY}):
            with self.assertRaises(ValueError):
                intake.verify_live(data["repository"], data["receipts"], lambda *args: bad)

    def test_live_failure_is_not_a_pass(self):
        def unavailable(*args):
            raise OSError("GitHub unavailable")
        with self.assertRaises(OSError):
            intake.verify_live(fixture()["repository"], fixture()["receipts"], unavailable)

    def test_git_gate_includes_untracked_and_deleted_files(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def git(*args):
                return subprocess.check_output(["git", "-C", tmp, *args], stderr=subprocess.DEVNULL).decode().strip()
            git("init")
            (root / "outside.txt").write_text("baseline")
            git("add", ".")
            git("-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "baseline")
            base = git("rev-parse", "HEAD")
            (root / "planning").mkdir()
            (root / intake.LEDGER).write_text(json.dumps(fixture()))
            self.assertEqual(intake.main(["--root", tmp, "--base", base]), 0)
            (root / "untracked.txt").write_text("new")
            self.assertEqual(intake.main(["--root", tmp, "--base", base]), 1)
            (root / "untracked.txt").unlink()
            (root / "outside.txt").unlink()
            self.assertEqual(intake.main(["--root", tmp, "--base", base]), 1)

    def test_missing_ledger_and_invalid_base_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(intake.main(["--root", tmp]), 1)
            root = Path(tmp)
            (root / "planning").mkdir()
            (root / intake.LEDGER).write_text(json.dumps(fixture()))
            self.assertEqual(intake.main(["--root", tmp, "--base", "main"]), 1)
            self.assertEqual(intake.main(["--root", tmp, "--live"]), 1)


if __name__ == "__main__":
    unittest.main()
