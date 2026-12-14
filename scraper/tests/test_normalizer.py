from __future__ import annotations

from datetime import UTC, datetime

from volleyboard_scraper.core.normalizer import (
    build_maps_urls,
    clean_competition_title,
    detect_match_status,
    infer_gender_from_text,
    is_bye_marker,
    normalize_name,
    parse_set_scores,
)
from volleyboard_scraper.schemas.scraped import ScrapedVenue


def test_normalize_name_folds_accents_and_punctuation() -> None:
    assert normalize_name("  Città di Castello  ") == "citta di castello"
    assert normalize_name("Balena CSI Gialloblu'") == "balena csi gialloblu"


def test_parse_set_scores_variants() -> None:
    assert parse_set_scores("25-21 22-25 25-19") == ["25-21", "22-25", "25-19"]
    assert parse_set_scores("(25/18, 25/20, 25/15)") == ["25-18", "25-20", "25-15"]
    assert parse_set_scores("-") == []


def test_is_bye_marker() -> None:
    assert is_bye_marker("RIPOSA") is True
    assert is_bye_marker("Turno di riposo") is True
    assert is_bye_marker("-") is True
    assert is_bye_marker("Sanfa Volley") is False


def test_detect_match_status_italian_labels() -> None:
    dt = datetime(2026, 11, 3, 20, 0, tzinfo=UTC)
    assert (
        detect_match_status("Rinviata per maltempo", match_date=dt, home_sets=None, away_sets=None)
        == "POSTPONED"
    )
    assert (
        detect_match_status("Da definire", match_date=None, home_sets=None, away_sets=None)
        == "TBD"
    )
    assert (
        detect_match_status("", match_date=dt, home_sets=3, away_sets=1) == "FINISHED"
    )
    assert (
        detect_match_status("", match_date=dt, home_sets=None, away_sets=None) == "SCHEDULED"
    )


def test_infer_gender_and_maps_urls() -> None:
    assert infer_gender_from_text("Pallavolo / Open Misto") == "MIXED"
    assert infer_gender_from_text("Under 16 Femminile") == "F"
    assert infer_gender_from_text("Under 17 Maschile") == "M"

    venue = ScrapedVenue(
        name="PalaPanini",
        address="Viale dello Sport 25",
        city="Modena",
        province="MO",
    )
    coords_urls = build_maps_urls(venue, lat=44.6334, lng=10.9519)
    assert "44.633400,10.951900" in coords_urls["google_maps"]
    assert "maps.apple.com" in coords_urls["apple_maps"]
    assert "waze.com" in coords_urls["waze"]

    fallback_urls = build_maps_urls(venue)
    assert "PalaPanini" in fallback_urls["google_maps"]


def test_gender_inference_and_clean_competition_title() -> None:
    assert infer_gender_from_text("PVO / Allieve") == "F"
    assert infer_gender_from_text("PVO / Mini Allieve") == "F"
    assert infer_gender_from_text("Ragazze Under 14") == "F"
    assert infer_gender_from_text("Juniores F") == "F"
    assert infer_gender_from_text("PVO / Pvo Under 13 Fem.") == "F"
    assert infer_gender_from_text("PVO / Giovanissime") == "F"
    assert infer_gender_from_text("PVO / Libere") == "F"
    assert infer_gender_from_text("Allievi Under 16") == "M"
    assert infer_gender_from_text("Ragazzi") == "M"
    assert infer_gender_from_text("Under 15 M") == "M"

    assert clean_competition_title("PVO / Allieve") == "Allieve"
    assert clean_competition_title("Naz. PVO / Open Femm.") == "Open Femminile"
    assert clean_competition_title("PVO / Pvo Under 13 Fem.") == "Under 13 Femminile"
    assert clean_competition_title("PVO / 02 Under 12") == "Under 12"
    assert clean_competition_title("PADOVA - Pallavolo / Under 14 F") == "Under 14 F"

