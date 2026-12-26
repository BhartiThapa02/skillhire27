"""A small skill vocabulary: how each skill is written, and which skills sit close together."""
import re

ALIASES = {
    "Python": ["python", "python3"], "Django": ["django"], "Django REST": ["django rest", "django rest framework", "drf"],
    "Flask": ["flask"], "FastAPI": ["fastapi", "fast api"], "JavaScript": ["javascript", "js", "es6"],
    "TypeScript": ["typescript", "ts"], "React": ["react", "reactjs", "react.js"], "Next.js": ["next.js", "nextjs"],
    "Vue": ["vue", "vuejs", "vue.js"], "Angular": ["angular", "angularjs"], "Node.js": ["node.js", "nodejs", "node"],
    "Express": ["express.js", "expressjs", "express"], "HTML": ["html", "html5"], "CSS": ["css", "css3"],
    "Tailwind CSS": ["tailwind", "tailwindcss", "tailwind css"], "Bootstrap": ["bootstrap"], "Redux": ["redux"],
    "Java": ["java"], "Spring Boot": ["spring boot", "springboot"], "Kotlin": ["kotlin"], "Swift": ["swift"],
    "Go": ["golang"], "C++": ["c++", "cpp"], "C#": ["c#"], ".NET": [".net", "dotnet"], "PHP": ["php"],
    "Laravel": ["laravel"], "Ruby on Rails": ["ruby on rails", "rails"], "Flutter": ["flutter"],
    "React Native": ["react native"], "Android": ["android"], "SQL": ["sql"], "PostgreSQL": ["postgresql", "postgres"],
    "MySQL": ["mysql"], "MongoDB": ["mongodb", "mongo"], "Redis": ["redis"], "GraphQL": ["graphql"],
    "REST APIs": ["rest api", "rest apis", "restful api", "restful apis", "restful"], "Docker": ["docker"],
    "Kubernetes": ["kubernetes", "k8s"], "AWS": ["aws", "amazon web services"], "Azure": ["azure"],
    "Google Cloud": ["google cloud", "gcp"], "Terraform": ["terraform"], "CI/CD": ["ci/cd", "cicd", "continuous integration"],
    "Jenkins": ["jenkins"], "GitHub Actions": ["github actions"], "Linux": ["linux", "ubuntu"], "Git": ["git", "github", "gitlab"],
    "Celery": ["celery"], "Kafka": ["kafka"], "RabbitMQ": ["rabbitmq"], "Microservices": ["microservices", "microservice"],
    "Machine Learning": ["machine learning", "ml"], "Deep Learning": ["deep learning"], "NLP": ["nlp", "natural language processing"],
    "LLMs": ["llm", "llms", "large language models", "generative ai", "genai"], "PyTorch": ["pytorch"],
    "TensorFlow": ["tensorflow"], "scikit-learn": ["scikit-learn", "sklearn"], "Pandas": ["pandas"], "NumPy": ["numpy"],
    "Data Analysis": ["data analysis", "data analytics"], "Statistics": ["statistics"], "Power BI": ["power bi", "powerbi"],
    "Tableau": ["tableau"], "Excel": ["excel", "ms excel"], "Airflow": ["airflow"], "Spark": ["spark", "pyspark"],
    "ETL": ["etl"], "Selenium": ["selenium"], "Playwright": ["playwright"], "Pytest": ["pytest"], "Jest": ["jest"],
    "Manual Testing": ["manual testing"], "Test Automation": ["test automation", "automation testing"], "Postman": ["postman"],
    "Figma": ["figma"], "UI Design": ["ui design", "ui/ux", "user interface design"], "UX Research": ["ux research", "user research"],
    "Prototyping": ["prototyping", "wireframing"], "Product Management": ["product management"], "Agile": ["agile"], "Scrum": ["scrum"],
    "Jira": ["jira"], "SEO": ["seo"], "Content Writing": ["content writing", "copywriting"], "Google Analytics": ["google analytics", "ga4"],
    "Digital Marketing": ["digital marketing"], "Cybersecurity": ["cybersecurity", "cyber security", "information security"],
    "Communication": ["communication skills"],
}

# Knowing one skill in a group earns half credit for another in the same group.
RELATED = [
    {"Django", "Flask", "FastAPI"}, {"Django", "Django REST"}, {"Django REST", "FastAPI", "REST APIs"},
    {"React", "Vue", "Angular"}, {"React", "Next.js"}, {"React", "React Native"}, {"Flutter", "React Native"},
    {"JavaScript", "TypeScript"}, {"Node.js", "Express"}, {"CSS", "Tailwind CSS", "Bootstrap"},
    {"PostgreSQL", "MySQL", "SQL"}, {"AWS", "Azure", "Google Cloud"}, {"Docker", "Kubernetes"},
    {"CI/CD", "Jenkins", "GitHub Actions"}, {"Kafka", "RabbitMQ", "Celery"}, {"PyTorch", "TensorFlow", "Deep Learning"},
    {"Machine Learning", "scikit-learn", "Deep Learning"}, {"NLP", "LLMs"}, {"Pandas", "NumPy", "Data Analysis"},
    {"Power BI", "Tableau"}, {"Selenium", "Playwright", "Test Automation"}, {"Java", "Kotlin"}, {"Spring Boot", "Java"},
    {"Android", "Kotlin"}, {"C#", ".NET"}, {"PHP", "Laravel"}, {"Airflow", "ETL", "Spark"}, {"Agile", "Scrum"},
    {"Figma", "UI Design", "Prototyping"}, {"SEO", "Digital Marketing", "Google Analytics"}, {"Pytest", "Test Automation"},
]

CANONICAL = {alias: name for name, aliases in ALIASES.items() for alias in [*aliases, name.lower()]}
# "Node.js" must not count as "js" and "C++" must not count as "C", so edges are strict.
_PATTERN = re.compile(
    r"(?<![\w.+#-])(" + "|".join(re.escape(a) for a in sorted(CANONICAL, key=len, reverse=True)) + r")(?![\w+#-]|\.\w)",
    re.IGNORECASE,
)
# Everyday English words that only count as skills when typed as a skill, not found in a sentence.
AMBIGUOUS = {"express", "node", "spark", "go", "rails", "swift", "excel", "ts", "js", "ml"}
_EXACT = {"express": "Express", "node": "Node", "spark": "Spark", "go": "Go", "rails": "Rails", "swift": "Swift", "excel": "Excel", "ts": "TS", "js": "JS", "ml": "ML"}


def normalise(skills):
    """Clean, de-duplicate and use one spelling: ["reactjs", "React "] becomes ["React"]."""
    result, seen = [], set()
    for skill in skills:
        text = " ".join(str(skill).split())[:40]
        name = CANONICAL.get(text.lower(), text)
        if name and name.lower() not in seen:
            seen.add(name.lower())
            result.append(name)
    return result


def extract(text):
    """Find known skills in free text such as a resume."""
    found = []
    for match in _PATTERN.finditer(text):
        word = match.group(1)
        if word.lower() in AMBIGUOUS and (word != _EXACT[word.lower()] or word == "Go"):
            continue
        found.append(CANONICAL[word.lower()])
    return normalise(found)


def related_to(skill, owned):
    """Return a skill the person has that is close to the one asked for, if any."""
    for group in RELATED:
        if skill in group:
            for other in owned:
                if other in group and other != skill:
                    return other
    return None