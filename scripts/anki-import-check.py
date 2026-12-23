"""Imports packages made by the app's own code (scripts/make-test-apkg.ts) into throwaway
collections with Anki's real importer, and checks that updates keep the user's progress.

    npm run test:anki
"""

import json
import sqlite3
import subprocess
import tempfile
import zipfile
from pathlib import Path

from anki.collection import Collection, ImportAnkiPackageRequest
from anki.scheduler.v3 import CardAnswer

ROOT = Path(__file__).resolve().parent.parent
DECK = "Import Check"
NOTE_TYPE = "Bible Memorization"
PRESET_ID = 1700000000124
OLD_PRESET_ID = 1700000000123  # exports before December 2026: 5 new cards a day
CSS_MARKER = "/* newer template */"


def equal(actual, expected, what: str) -> None:
    assert actual == expected, f"{what}\n  expected {expected!r}\n  got      {actual!r}"


def patch_package(source: Path, target: Path, patch) -> None:
    """Copies a package, changing the JSON columns of its `col` row."""
    with zipfile.ZipFile(source) as z:
        files = {name: z.read(name) for name in z.namelist()}
    db = sqlite3.connect(":memory:")
    db.deserialize(files["collection.anki2"])
    row = db.execute("select models, decks, dconf from col").fetchone()
    db.execute("update col set models = ?, decks = ?, dconf = ?", patch(*row))
    db.commit()
    files["collection.anki2"] = db.serialize()
    with zipfile.ZipFile(target, "w") as z:
        for name, data in files.items():
            z.writestr(name, data)


def newer_template(models: str, decks: str, dconf: str):
    parsed = json.loads(models)
    for model in parsed.values():
        model["mod"] += 1
        model["css"] += CSS_MARKER
    return json.dumps(parsed), decks, dconf


def old_preset(models: str, decks: str, dconf: str):
    new, old = str(PRESET_ID), str(OLD_PRESET_ID)
    assert new in json.loads(dconf), "the preset id has changed"
    parsed = json.loads(dconf.replace(new, old))
    parsed[old]["new"]["perDay"] = 5
    return models, decks.replace(new, old), json.dumps(parsed)


class User:
    """An Anki user with an empty collection."""

    def __init__(self, packages: Path):
        self.packages = packages
        self.dir = tempfile.TemporaryDirectory()
        self.col = Collection(str(Path(self.dir.name) / "collection.anki2"))

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.col.close()
        self.dir.cleanup()

    def load(self, name: str, presets: bool = False):
        """Imports with the options Anki's import screen starts with. `presets` is its "Import any deck presets"."""
        options = self.col._backend.get_import_anki_package_presets()
        options.with_deck_configs = presets
        path = str(self.packages / f"{name}.apkg")
        log = self.col.import_anki_package(ImportAnkiPackageRequest(package_path=path, options=options)).log
        self.col.models._clear_cache()  # the importer bypasses the Python wrapper's cache
        return log

    def note_ids(self) -> dict[str, int]:
        return dict(self.col.db.all("select guid, id from notes"))

    def card(self, guid: str):
        """The note's card; fails if it has more than one."""
        [card_id] = self.col.card_ids_of_note(self.note_ids()[guid])
        return self.col.get_card(card_id)

    def deck_of(self, guid: str) -> str:
        return self.col.decks.name(self.card(guid).did)

    def queue(self) -> list[str]:
        """The new cards Anki would show today, in order."""
        self.col.decks.select(self.col.decks.id_for_name(DECK))
        queued = self.col.sched.get_queued_cards(fetch_limit=100).cards
        return [self.col.get_card(q.card.id).note().guid for q in queued if q.card.queue == 0]

    def study_one(self) -> str:
        """Answers the first card Easy, which makes it a review card. Returns its guid."""
        self.col.decks.select(self.col.decks.id_for_name(DECK))
        card = self.col.sched.getCard()
        states = self.col._backend.get_scheduling_states(card.id)
        self.col.sched.answer_card(self.col.sched.build_answer(card=card, states=states, rating=CardAnswer.EASY))
        card.load()
        assert card.type == 2 and card.ivl >= 1, "the studied card is a review card"
        return card.note().guid

    def progress(self, guids) -> tuple:
        """Every column of the notes' cards, and the whole review history."""
        ids = [self.card(g).id for g in guids]
        cards = [self.col.db.first("select * from cards where id = ?", i) for i in ids]
        return cards, self.col.db.all("select * from revlog")

    def preset(self) -> dict:
        return self.col.decks.get_config(self.col.decks.by_name(DECK)["conf"])

    def set_deck(self, **changes) -> None:
        deck = self.col.decks.by_name(DECK)
        deck.update(changes)
        self.col.decks.save(deck)


def guids(build: dict) -> list[str]:
    return [n["guid"] for n in build["notes"]]


def check_content(user: User, build: dict, what: str) -> None:
    """Every note of the build is in the collection as written, tags included."""
    ids = user.note_ids()
    for spec in build["notes"]:
        note = user.col.get_note(ids[spec["guid"]])
        equal(dict(note.items()), spec["fields"], f"{what}: fields")
        equal(note.tags, [build["tag"]], f"{what}: tags are replaced, not merged")


def check_update(user: User, m: dict) -> None:
    col = user.col
    v1, v2, v3 = guids(m["v1"]), guids(m["v2"]), guids(m["v3Split"])
    assert {*v1[:3], v1[4]} <= set(v2) <= set(v3), "guids stay the same from one export to the next"
    [removed], [added] = set(v1) - set(v2), set(v2) - set(v1)
    first, second = v1[:2]

    user.load("v1")
    equal(len(v1), 5, "the first export has a card for each verse")
    equal(set(user.note_ids()), set(v1), "v1: guids")
    check_content(user, m["v1"], "v1")
    equal({user.deck_of(g) for g in v1}, {DECK}, "v1: deck")
    equal(user.queue(), v1, "v1: new cards come in list order")

    question, answer = user.card(second).question(), user.card(second).answer()
    assert "<a class=hint" in question and "display: none" in question, "the hint is hidden behind a link"
    assert 'class="context"' in question, "the front shows the lead-in"
    assert 'class="context"' not in user.card(first).question(), "no lead-in markup without a lead-in"
    assert 0 < answer.index('<hr id="answer">') < answer.index('class="answer"'), "answer below the divider"
    assert 'class="info"' in answer and 'class="info"' not in question, "info on the back only"

    equal(user.study_one(), first, "the first verse is studied first")
    ids, before = user.note_ids(), user.progress(v1)
    assert m["v1"]["notes"][0]["fields"]["Answer"] != m["v2"]["notes"][0]["fields"]["Answer"], "v2 edits the studied note"

    user.load("v2")
    check_content(user, m["v2"], "v2")
    equal(user.note_ids(), {**ids, added: user.note_ids()[added]}, "v2: notes keep their ids, one is new")
    equal(user.progress(v1), before, "v2: cards and review history are kept")
    equal((user.deck_of(added), user.card(added).type), (DECK, 0), "v2: the added card is new, in the deck")
    # Known limits: old cards keep their old order, so the added one comes late, and the removed one stays.
    equal(user.queue(), [second, v1[2], added, removed, v1[4]], "v2: order of the new cards")
    equal(list(col.find_notes(m["v2"]["search"])), [ids[removed]], "v2: the cleanup search finds the removed note")

    log = user.load("v2")
    equal((len(log.new), len(log.updated)), (0, 0), "the same package again changes nothing")

    ids = user.note_ids()
    [second_part] = set(v3) - set(v2)
    user.load("v3Split")
    check_content(user, m["v3Split"], "split")
    equal(user.note_ids(), {**ids, second_part: user.note_ids()[second_part]}, "split: only the second part is new")
    equal(user.progress(v1), before, "split: the first part keeps the verse's card and progress")
    equal(user.card(second_part).type, 0, "split: the second part is a new card")
    equal(list(col.find_notes(m["v3Split"]["search"])), [ids[removed]], "split: the cleanup search")

    model_id = col.models.by_name(NOTE_TYPE)["id"]
    user.load("newerTemplate")
    model = col.models.by_name(NOTE_TYPE)
    assert model["css"].endswith(CSS_MARKER), "a newer template replaces the old one"
    equal(model["id"], model_id, "template: note type id")
    equal([n.name for n in col.models.all_names_and_ids() if NOTE_TYPE in n.name], [NOTE_TYPE], "one note type")
    equal(user.progress(v1), before, "template: progress is kept")


def check_rename(user: User, m: dict) -> None:
    v1, renamed = guids(m["v1"]), guids(m["v2Renamed"])
    user.load("v1")
    user.load("v2Renamed")
    check_content(user, m["v2Renamed"], "rename")
    equal(set(user.note_ids()), {*v1, *renamed}, "rename: no duplicates")
    # Known limit: Anki matches decks by name, so a renamed deck becomes a second one.
    for guid in {*v1, *renamed}:
        equal(user.deck_of(guid), DECK if guid in v1 else "Import Check Renamed", "rename: deck")


def check_two_decks(user: User, m: dict) -> None:
    """Exported in the same second, their packages hold the same deck, note and card ids."""
    user.load("v1")
    user.load("otherDeck")
    for name in ("v1", "otherDeck"):
        check_content(user, m[name], name)
        equal({user.deck_of(g) for g in guids(m[name])}, {m[name]["deckName"]}, "two decks: deck")


def check_preset_ticked(user: User, m: dict) -> None:
    default = user.col.decks.get_config(1)
    user.load("v1", presets=True)
    preset = user.preset()
    equal((preset["id"], preset["name"], preset["new"]["perDay"]), (PRESET_ID, "manna.cards", 3), "preset")
    equal(user.queue(), guids(m["v1"])[:3], "Anki serves 3 new cards")
    # Anki reads an empty list as seven normal days, which its own default spells out.
    preset["easyDaysPercentages"] = preset["easyDaysPercentages"] or [1.0] * 7
    preset["new"]["perDay"] = default["new"]["perDay"]
    for key in ("id", "name", "mod", "usn"):
        del preset[key], default[key]
    equal(preset, default, "the preset is otherwise Anki's default")
    assert user.col._backend.get_import_anki_package_presets().with_deck_configs, "Anki remembers the tick"

    user.load("v2", presets=True)
    equal(user.preset()["id"], PRESET_ID, "the deck stays on the preset")
    equal(len(user.col.decks.all_config()), 2, "the preset is imported once")

    # The user's own limits.
    preset = user.preset()
    preset["new"]["perDay"] = 7
    user.col.decks.update_config(preset)
    user.set_deck(newLimit=9)
    user.load("v2", presets=True)
    equal(user.preset()["new"]["perDay"], 7, "a limit changed in the preset is kept")
    equal(user.col.decks.by_name(DECK)["newLimit"], 9, "a limit set for this deck only is kept")

    own = user.col.decks.add_config("My preset")["id"]
    user.set_deck(conf=own)
    user.load("v2")
    equal(user.preset()["id"], own, "not ticked, the deck stays on the user's preset")
    user.load("v2", presets=True)
    equal(user.preset()["id"], PRESET_ID, "known limit: ticked, the deck moves back to ours")


def check_preset_ticked_later(user: User, m: dict) -> None:
    decks = user.col.decks
    default = decks.get_config(1)
    default["new"]["perDay"] = 11
    decks.update_config(default)
    decks.id("On Default")
    own_deck = decks.get(decks.id("On my preset"))
    own_deck["conf"] = decks.add_config("My preset")["id"]
    decks.save(own_deck)

    user.load("v1")
    equal(user.preset()["id"], 1, "not ticked, the deck uses Default")
    equal(len(decks.all_config()), 2, "not ticked, no preset is added")
    user.study_one()

    def others():
        return (
            [c for c in decks.all_config() if c["id"] != PRESET_ID],
            [decks.by_name(name) for name in ("Default", "On Default", "On my preset")],
            user.progress(guids(m["v1"])),
        )

    before = others()
    user.load("v1", presets=True)
    equal(user.preset()["id"], PRESET_ID, "ticked, the deck moves to the preset")
    equal(others(), before, "progress and the user's other decks and presets are unchanged")
    user.load("v2")
    equal(user.preset()["id"], PRESET_ID, "a later import without the tick leaves it there")


def check_old_preset(user: User, m: dict) -> None:
    user.load("oldPreset", presets=True)
    old = user.preset()
    equal((old["id"], old["new"]["perDay"]), (OLD_PRESET_ID, 5), "old export")
    user.study_one()
    before = user.progress(guids(m["v1"]))
    user.load("v1", presets=True)
    equal(user.preset()["new"]["perDay"], 3, "a new export moves the deck to 3 a day")
    equal(user.progress(guids(m["v1"])), before, "old preset: progress is kept")
    equal(user.col.decks.get_config(OLD_PRESET_ID), old, "the old preset stays as it was")


with tempfile.TemporaryDirectory() as tmp:
    packages = Path(tmp)
    subprocess.run(["npx", "tsx", "scripts/make-test-apkg.ts", tmp], cwd=ROOT, check=True)
    manifest = json.loads((packages / "manifest.json").read_text())
    patch_package(packages / "v3Split.apkg", packages / "newerTemplate.apkg", newer_template)
    patch_package(packages / "v1.apkg", packages / "oldPreset.apkg", old_preset)
    for check in (
        check_update,
        check_rename,
        check_two_decks,
        check_preset_ticked,
        check_preset_ticked_later,
        check_old_preset,
    ):
        with User(packages) as user:
            check(user, manifest)
        print(f"ok  {check.__name__}")
