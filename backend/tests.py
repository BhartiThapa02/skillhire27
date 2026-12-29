"""Run with: python manage.py test"""
from datetime import timedelta
from unittest.mock import patch

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import CandidateProfile, User
from demo.workspace import remove_old_workspaces, resume_docx, seed_catalogue
from hiring.models import Application
from jobs.models import Company, Job
from matching.skills import extract, normalise


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.boss, self.other_boss = self.person("boss", "employer"), self.person("other", "employer")
        self.asha, self.ravi = self.person("asha"), self.person("ravi")
        for user in (self.asha, self.ravi):
            CandidateProfile.objects.create(user=user, skills=["Python", "Flask"], experience_years=2, location="Pune")
        self.company = Company.objects.create(owner=self.boss, name="Acme", is_verified=True)
        Company.objects.create(owner=self.other_boss, name="Rival", is_verified=True)
        self.job = self.make_job()

    def person(self, name, role="candidate"):
        return User.objects.create_user(f"{name}@example.com", "a-Long-pass-9", name=name.title(), role=role)

    def make_job(self, **extra):
        data = {"title": "Python Developer", "description": "Build APIs", "skills": ["Python", "Django", "AWS"], "location": "Pune"}
        return Job.objects.create(company=self.company, **{**data, **extra})

    def client_for(self, user=None):
        client = APIClient()
        if user:
            client.force_authenticate(user)
        return client

    def apply(self, user=None, job=None):
        response = self.client_for(user or self.asha).post(f"/api/jobs/{(job or self.job).id}/apply", {"cover_letter": "Hi"})
        self.assertEqual(response.status_code, 201, response.data)
        return response.data["id"]


class AccessTests(Base):
    """People can only see and change what belongs to them."""
    def test_visitors_cannot_change_jobs(self):
        for method in ("patch", "put", "delete"):
            self.assertIn(getattr(self.client_for(), method)(f"/api/jobs/{self.job.id}", {}).status_code, (403, 405))
            self.assertEqual(getattr(self.client_for(), method)(f"/api/employer/jobs/{self.job.id}", {}).status_code, 403)

    def test_employers_only_reach_their_own_jobs_and_applicants(self):
        pk, rival = self.apply(), self.client_for(self.other_boss)
        self.assertEqual(rival.delete(f"/api/employer/jobs/{self.job.id}").status_code, 404)
        self.assertEqual(rival.get(f"/api/applications/{pk}").status_code, 404)
        self.assertEqual(rival.get(f"/api/applications/{pk}/resume").status_code, 404)
        self.assertEqual(rival.post(f"/api/applications/{pk}/status", {"status": "hired"}).status_code, 404)
        self.assertEqual(rival.get("/api/applications").data, [])

    def test_candidate_cannot_hire_themselves_or_read_notes(self):
        pk = self.apply()
        self.client_for(self.boss).put(f"/api/applications/{pk}/notes", {"notes": "PRIVATE"})
        candidate = self.client_for(self.asha)
        self.assertEqual(candidate.post(f"/api/applications/{pk}/status", {"status": "hired"}).status_code, 403)
        self.assertEqual(candidate.patch(f"/api/applications/{pk}", {"status": "hired"}).status_code, 405)
        self.assertNotIn(b"PRIVATE", candidate.get(f"/api/applications/{pk}").content)
        self.assertNotIn(b"PRIVATE", candidate.get("/api/applications").content)
        self.assertEqual(self.client_for(self.ravi).get(f"/api/applications/{pk}").status_code, 404)

    def test_employer_cannot_verify_own_company(self):
        client = self.client_for(self.person("new", "employer"))
        data = client.put("/api/employer/company", {"name": "Mine", "is_verified": True, "is_sample": True}).data
        self.assertFalse(data["is_verified"] or data["is_sample"])
        made = client.post("/api/employer/jobs", {"title": "X", "description": "d", "skills": ["Python"], "location": "Pune"}, format="json")
        self.assertEqual(made.status_code, 201)
        self.assertEqual(self.client_for().get(f"/api/jobs/{made.data['id']}").status_code, 404)

    def test_registration_cannot_grant_admin(self):
        client = APIClient(enforce_csrf_checks=True)
        body = {"email": "x@example.com", "name": "X", "role": "employer", "password": "a-Long-pass-9", "is_staff": True}
        self.assertEqual(client.post("/api/auth/register", body).status_code, 403)
        token = client.get("/api/auth/session").data["csrf"]
        self.assertEqual(client.post("/api/auth/register", body, headers={"X-CSRFToken": token}).status_code, 201)
        self.assertFalse(User.objects.get(email="x@example.com").is_staff)

    def test_unsafe_links_are_refused(self):
        response = self.client_for(self.asha).patch("/api/profile", {"github": "javascript:alert(1)"})
        self.assertEqual(response.status_code, 400)


class HiringTests(Base):
    def test_full_journey(self):
        pk, boss, asha = self.apply(), self.client_for(self.boss), self.client_for(self.asha)
        self.assertEqual(boss.get("/api/notifications").data["unread"], 1)
        self.assertEqual(asha.post(f"/api/jobs/{self.job.id}/apply").status_code, 400)
        self.assertEqual(boss.post(f"/api/applications/{pk}/status", {"status": "interview"}).status_code, 400)
        when = (timezone.now() + timedelta(days=1)).isoformat()
        self.assertEqual(boss.post(f"/api/applications/{pk}/status", {"status": "interview", "interview_at": when}).status_code, 200)
        self.assertEqual(asha.post(f"/api/applications/{pk}/messages", {"text": "Thanks!"}).status_code, 200)
        boss.post(f"/api/applications/{pk}/status", {"status": "hired"})
        detail = asha.get(f"/api/applications/{pk}").data
        self.assertEqual([h["status"] for h in detail["history"]], ["applied", "interview", "hired"])
        self.assertEqual(asha.post(f"/api/applications/{pk}/withdraw").status_code, 400)
        self.assertEqual(boss.get("/api/employer/dashboard").data["funnel"][3]["count"], 1)

    def test_withdrawn_application_is_closed_to_the_employer(self):
        pk = self.apply()
        self.client_for(self.asha).post(f"/api/applications/{pk}/withdraw")
        boss = self.client_for(self.boss)
        self.assertEqual(boss.post(f"/api/applications/{pk}/status", {"status": "hired"}).status_code, 400)
        self.assertEqual(boss.get(f"/api/applications/{pk}/resume").status_code, 403)
        self.assertEqual(boss.get("/api/applications").data, [])

    def test_expired_and_closed_jobs(self):
        old = self.make_job(title="Old", deadline=timezone.localdate() - timedelta(days=1))
        closed = self.make_job(title="Closed", is_open=False)
        self.assertEqual(self.client_for().get("/api/jobs").data["count"], 1)
        for job in (old, closed):
            self.assertEqual(self.client_for(self.asha).post(f"/api/jobs/{job.id}/apply").status_code, 404)

    def test_search_filters(self):
        self.make_job(title="React Developer", skills=["React"], location="Delhi", work_mode="remote")
        get = lambda q: self.client_for().get(f"/api/jobs?{q}").data["count"]  # noqa: E731
        self.assertEqual((get("q=react"), get("q=django"), get("location=pune"), get("work_mode=remote")), (1, 1, 1, 1))
        self.assertEqual(self.client_for().get("/api/jobs?salary=abc").status_code, 400)


class MatchingTests(Base):
    def test_score_is_explained_and_adds_up(self):
        match = self.client_for(self.asha).get(f"/api/jobs/{self.job.id}").data["match"]
        self.assertEqual([s["state"] for s in match["skills"]], ["have", "related", "missing"])
        self.assertEqual(match["skills"][1]["via"], "Flask")
        self.assertAlmostEqual(sum(p["points"] for p in match["parts"]), match["score"], delta=1)
        self.assertEqual(sum(p["max"] for p in match["parts"]), 100)

    def test_better_fit_scores_higher(self):
        before = self.client_for(self.asha).get(f"/api/jobs/{self.job.id}").data["match"]["score"]
        CandidateProfile.objects.filter(user=self.asha).update(skills=["Python", "Django", "AWS"])
        self.assertGreater(self.client_for(self.asha).get(f"/api/jobs/{self.job.id}").data["match"]["score"], before)

    def test_new_candidate_is_asked_for_skills(self):
        client = self.client_for(self.asha)
        self.assertTrue(client.get("/api/matches").data["has_skills"])
        CandidateProfile.objects.filter(user=self.asha).update(skills=[])
        self.assertFalse(client.get("/api/matches").data["has_skills"])

    def test_skill_names(self):
        self.assertEqual(normalise(["reactjs", "React ", "postgres"]), ["React", "PostgreSQL"])
        self.assertEqual(extract("HTML/CSS, github.com/asha"), ["HTML", "CSS"])
        self.assertEqual(extract("Built with Node.js, C++ and k8s. I express ideas and go home."), ["Node.js", "C++", "Kubernetes"])

    def test_resume_upload(self):
        data = resume_docx("Asha", "Developer", "Pune", 2, ["Python", "Docker", "Redis"], "I build things.")
        client = self.client_for(self.asha)
        response = client.post("/api/profile/resume", {"resume": SimpleUploadedFile("cv.docx", data)})
        self.assertEqual(response.data["added_skills"], ["Docker", "Redis"])
        self.assertIn("attachment", client.get("/api/profile/resume")["Content-Disposition"])
        for name, content in (("cv.pdf", b"<script>alert(1)</script>"), ("cv.pdf", b"%PDF-broken"), ("cv.docx", b"PK\x03\x04bad")):
            self.assertEqual(client.post("/api/profile/resume", {"resume": SimpleUploadedFile(name, content)}).status_code, 400)


class WritingHelpTests(Base):
    def test_template_without_a_key(self):
        response = self.client_for(self.asha).post(f"/api/jobs/{self.job.id}/cover-letter")
        self.assertEqual(response.data["source"], "template")
        self.assertIn("Python", response.data["text"])

    @patch("matching.ai.requests.post")
    def test_gemini_with_a_key_and_when_it_fails(self, post):
        with self.settings(GEMINI_API_KEY="k"):
            post.return_value.json.return_value = {"candidates": [{"content": {"parts": [{"text": "Hello, from the model"}]}}]}
            client = self.client_for(self.asha)
            self.assertEqual(client.post(f"/api/jobs/{self.job.id}/cover-letter").data["source"], "gemini")
            self.assertNotIn(self.asha.email, str(post.call_args))
            post.return_value.json.return_value = {"candidates": []}
            self.assertEqual(client.post(f"/api/jobs/{self.job.id}/cover-letter").data["source"], "template")


class DemoTests(TestCase):
    def setUp(self):
        cache.clear()
        seed_catalogue()

    def demo(self, role):
        client = APIClient()
        self.assertEqual(client.post("/api/auth/demo", {"role": role}).status_code, 201)
        return client

    def test_seeding_twice_adds_nothing(self):
        before = (User.objects.count(), Job.objects.count())
        seed_catalogue()
        self.assertEqual(before, (User.objects.count(), Job.objects.count()))

    def test_each_visitor_gets_a_private_workspace(self):
        public = APIClient().get("/api/jobs").data["count"]
        one, two = self.demo("employer"), self.demo("employer")
        first = one.get("/api/applications").data
        self.assertEqual(len(first), 15)
        self.assertEqual(two.get(f"/api/applications/{first[0]['id']}").status_code, 404)
        self.assertEqual(APIClient().get("/api/jobs").data["count"], public)
        candidate = self.demo("candidate")
        self.assertEqual(len(candidate.get("/api/applications").data), 4)
        self.assertTrue(candidate.get("/api/matches").data["jobs"])
        # A candidate demo must never land inside an employer visitor's workspace.
        self.assertEqual(len(one.get("/api/applications").data), 15)
        self.assertFalse(Application.objects.filter(candidate__is_demo=True, job__company__owner__is_demo=True).exists())

    def test_old_workspaces_are_removed(self):
        self.demo("employer")
        User.objects.filter(is_demo=True).update(date_joined=timezone.now() - timedelta(hours=25))
        remove_old_workspaces()
        self.assertFalse(User.objects.filter(is_demo=True).exists())
        self.assertEqual(Application.objects.count(), 0)

    def test_sample_companies_reply_once(self):
        candidate = self.demo("candidate")
        job = candidate.get("/api/matches").data["jobs"][0]
        pk = candidate.post(f"/api/jobs/{job['id']}/apply", {"cover_letter": "Hi"}).data["id"]
        self.assertIsNone(candidate.get(f"/api/applications/{pk}").data["viewed_at"])
        Application.objects.filter(pk=pk).update(created_at=timezone.now() - timedelta(minutes=2))
        # Move the join date back too, because replies are only for jobs the visitor applied to.
        User.objects.filter(is_demo=True).update(date_joined=timezone.now() - timedelta(minutes=5))
        candidate.get("/api/notifications")
        candidate.get("/api/notifications")
        detail = candidate.get(f"/api/applications/{pk}").data
        self.assertEqual(detail["status"], "shortlisted")
        self.assertIsNotNone(detail["viewed_at"])
        self.assertEqual(len(detail["messages"]), 1)
        self.assertIn("automatic reply", detail["messages"][0]["text"])


class NotificationTests(Base):
    def test_candidate_hears_when_sent_and_when_opened(self):
        pk, boss, asha = self.apply(), self.client_for(self.boss), self.client_for(self.asha)
        texts = lambda: [n["text"] for n in asha.get("/api/notifications").data["items"]]
        self.assertEqual(texts(), ["Your application for Python Developer was sent to Acme"])
        self.assertIsNone(asha.get(f"/api/applications/{pk}").data["viewed_at"])
        boss.get(f"/api/applications/{pk}")
        boss.get(f"/api/applications/{pk}")
        self.assertEqual(len(texts()), 2)
        self.assertEqual(texts()[0], "Acme opened your application for Python Developer")
        self.assertIsNotNone(asha.get(f"/api/applications/{pk}").data["viewed_at"])    