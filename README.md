# SkillHire27

[![Checks](https://github.com/BhartiThapa02/skillhire27/actions/workflows/checks.yml/badge.svg)](https://github.com/BhartiThapa02/skillhire27/actions/workflows/checks.yml)

**A job portal that shows candidates and employers why a job is a match, not only a percentage.**

### [Open the live site](https://skillhire27.onrender.com)

Click **Try it as a candidate** or **Try it as an employer**. You get a private demo, with no sign-up.
The site runs on a free server, so the first visit can take about a minute to load.

![A candidate opens the demo, checks a match, drafts a cover letter with AI, applies and gets shortlisted](docs/apply-demo.gif)

## The problem

Many job portals show a list of jobs or a match score without a reason. Candidates don't know what they're missing, and employers don't know why someone is ranked first. SkillHire27 shows the reason behind every score to both sides.

## What it does

| Candidates | Employers |
|---|---|
| Upload a PDF or DOCX resume, and skills are read from it | See applicants sorted by fit, with the reasons |
| See the best jobs first, and which skills are missing | Drag people from applied to hired |
| Get a cover letter draft from AI | Get a job description draft from AI |
| Follow each application and get notifications | Book interviews, send messages and keep private notes |

An admin checks each new company. Its jobs become public only after that.

## Screenshots

**Homepage**
![Homepage with job search](docs/home.png)

**Why you match**
![Job page listing the skills a candidate has and is missing](docs/match-reasons.png)

**Hiring board**
![Board with applicants in Applied, Shortlisted, Interview, Hired and Not selected columns](docs/hiring-board.png)

**Employer dashboard**
![Dashboard with hiring stages, applications per day and upcoming interviews](docs/employer-dashboard.png)

## Built with

| Part | Technology |
|---|---|
| Backend | Python 3.13, Django 6.1, Django REST Framework |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router |
| Database | PostgreSQL on Neon |
| AI | Google Gemini API |
| Delivery | Docker, GitHub Actions, Render |

## How it fits together

```mermaid
flowchart LR
    U[Browser: React app] -->|JSON API| D[Django REST API]
    D --> P[(PostgreSQL)]
    D --> M[Matching engine in Python]
    D -->|drafts only| G[Gemini API]
    G -.->|slow or unavailable| T[Built-in template]
```

One server delivers both the React app and the API.

## How the match score works

| Part | Points | How it's worked out |
|---|---|---|
| Skills | 70 | Required and nice-to-have skills. A closely related skill earns half. |
| Experience | 15 | Years compared with the minimum asked |
| Wording | 10 | TF-IDF similarity between the profile and the job |
| Location | 5 | Same city, or remote |

The score uses rules, not a trained model. I chose the weights, so they aren't learned from hiring data. Name, age, gender and photo are never used. The code is in [`backend/matching/engine.py`](backend/matching/engine.py).

## Decisions I made

- **Rules for scoring, AI for writing.** The same details always give the same score, and every point has a reason. Gemini only drafts text that a person checks.
- **The site works without AI.** If one Gemini model is slow or busy, a second one is tried. If both fail, a template takes over.
- **Less personal data sent to AI.** The candidate's email and resume file aren't sent to Gemini.
- **Safer login.** The login cookie can't be read by scripts on the page, and Django's CSRF protection covers changes.
- **Private demos.** Each visitor gets a separate workspace, and old ones are deleted after 24 hours.

## Tests

22 automated tests cover permissions, the full hiring journey, matching, resume uploads and AI failures. GitHub Actions runs them on PostgreSQL after every push.

## Run it on your computer

You need Python 3.12 or newer and Node.js 22 or newer. These commands are for Windows PowerShell.

**Backend**

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
$env:DEBUG="true"
python manage.py migrate
python manage.py prepare_site
python manage.py runserver
```

**Frontend, in a second terminal**

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. It uses SQLite, so you don't need to install a database.
To run the tests, use `python manage.py test` in the `backend` folder.

## Known limits

- The site doesn't send emails yet, so there's no "forgot password" or email verification.
- Skills are read from a fixed list, so unusual ones may need to be added by hand.
- Sample companies are fictional. Their replies are automatic and marked as such.

## Credits

Office photo by Hammer Group on [Unsplash](https://unsplash.com).

Built by [Bharti Thapa](https://github.com/BhartiThapa02).