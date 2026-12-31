# CampusHire — Student Module (Full-Stack Python + Flask)

Organized full-stack placement portal with **separate Backend, Routes, Frontend, CSS, and JS folders**, SQLite database, hashed passwords, academic `minPercentage` eligibility checking, resume validation, duplicate application prevention, and a dedicated **Admin Login**.

## Credentials
- **Admin Login:** `Rahul9096@gmail.com` / `Rahul9096`
- **Demo Student Login:** `rahul@student.edu` / `pass123`

## Folder Structure
```text
student-module-fullstack/
├── backend/
│   ├── app.py                  # Main Flask server & blueprint registration
│   ├── models.py               # SQLite schema, seeded admin/student/jobs, score parser
│   ├── routes/
│   │   ├── __init__.py
│   │   ├── auth.py             # /api/register, /api/login (Student & Admin)
│   │   ├── student.py          # /api/profile, /resume, /jobs, /applications, /apply
│   │   └── admin.py            # /api/admin/students, /applications & status updates
│   ├── uploads/                # Saved validated resumes (.pdf, .doc, .docx <= 2 MB)
│   └── requirements.txt
├── frontend/
│   ├── index.html              # Fixed Tailwind v3 UI (Auth, Student & Admin dashboards)
│   ├── css/
│   │   └── style.css           # Custom animations & scrollbar
│   └── js/
│       └── app.js              # Wired to live Flask REST APIs
└── README.md
```

## How to Run
1. **Start the Python Flask Backend:**
   ```bash
   cd backend
   pip install -r requirements.txt
   python app.py
   ```
   The API starts on `http://127.0.0.1:5000` and auto-creates `database.db`.

2. **Open the Frontend:**
   Open `frontend/index.html` in any browser (or serve it with VS Code Live Server).
