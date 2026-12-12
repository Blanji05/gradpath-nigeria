from alerts import build_digest_content, send_email_alert
from intelligence import (
    assess_trust,
    classify_category,
    detect_departments,
    detect_sw_state,
    evaluate_match,
    extract_deadline,
    extract_with_python_nlp,
    score_cs_relevance,
)
from models import AlertSettings, StudentProfile


def test_classify_scholarship_nigeria_to_abroad():
    text = (
        "PTDF Overseas Postgraduate Scholarship 2027 for Nigerian Computer Science graduates "
        "pursuing MSc Artificial Intelligence and Cybersecurity in the United Kingdom. "
        "Fully funded tuition and stipend. Minimum 2:1 and NYSC required. Deadline: 20 March 2027."
    )
    opp = extract_with_python_nlp(text, url="https://scholarship.ptdf.gov.ng/")
    assert opp.category == "masters_scholarship"
    assert opp.region_scope == "international"
    assert opp.deadline == "2027-03-20"
    assert opp.requires_nysc is True
    assert opp.min_cgpa == "second_class_upper"
    assert opp.cs_relevance_score >= 70
    assert opp.trust is not None and opp.trust.level == "verified"


def test_nysc_ppa_south_west_detection():
    text = (
        "NYSC PPA placement at IITA Ibadan Oyo State for Agriculture, Biochemistry, and Computer Science "
        "corps members. Monthly PPA stipend paid."
    )
    opp = extract_with_python_nlp(text, url="https://www.iita.org/about/jobs/")
    assert opp.category == "nysc_ppa"
    assert opp.region_scope == "nigeria"
    assert opp.nigeria_state == "Oyo"
    assert detect_sw_state("Akure Ondo State FUTA") == "Ondo"
    assert "Agriculture & Environment" in detect_departments(text)


def test_scam_detection_flags_payment_request():
    trust = assess_trust(
        "http://bit.ly/fake-gt-form",
        "Pay a refundable processing fee and send CV to gmail for guaranteed visa graduate trainee.",
    )
    assert trust.level == "caution"
    assert trust.score < 50


def test_department_aware_eligibility_matcher():
    text = (
        "WHO Public Health Master's Scholarship for Medicine, Nursing, and Public Health graduates. "
        "Fully funded tuition and stipend."
    )
    opp = extract_with_python_nlp(text, url="https://tdr.who.int/")
    med_profile = StudentProfile(department="Medicine & Health Sciences", academic_status="fresh_graduate")
    law_profile = StudentProfile(department="Law & Social Sciences", academic_status="fresh_graduate")
    med_score, _ = evaluate_match(opp, med_profile)
    law_score, _ = evaluate_match(opp, law_profile)
    assert med_score > law_score


def test_email_alert_simulation_preview():
    profile = StudentProfile(full_name="Tunde", department="Engineering")
    settings = AlertSettings(email_enabled=True, email_address="tunde@example.com")
    subject, plain, html = build_digest_content(profile, [], mode="test")
    assert "Engineering" in subject
    assert "Tunde" in plain
    assert "Engineering" in html
    log = send_email_alert(settings, profile, [], mode="test")
    assert log.channel == "email"
    assert log.status in ("simulated", "sent")


def test_deadline_parser():
    assert extract_deadline("Apply before 15 January 2027")[0] == "2027-01-15"
    assert extract_deadline("Deadline: 2027-04-30")[0] == "2027-04-30"
    assert extract_deadline("Applications accepted on a rolling basis") == (None, True)
    assert classify_category("Summer SIWES Software Engineering Internship") == "internship"
    assert score_cs_relevance("B.Sc Computer Science Machine Learning Python Developer") >= 75
