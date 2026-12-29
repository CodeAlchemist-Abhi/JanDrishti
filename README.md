# JanDrishti 🇮🇳
### AI-Powered Citizen Governance & Officer Accountability Platform

**Making Government Offices More Accessible, Transparent and Accountable.**

JanDrishti is an intelligent citizen-governance platform designed to bridge the gap between citizens and government offices through real-time officer presence visibility, citizen reporting, transparent accountability mechanisms and AI-powered assistance.

Our primary mission is simple: **Help citizens know whether government officers are available in their designated offices, report unavailability and track accountability through a transparent digital platform.**

---

## 🎯 The Problem

Citizens frequently face difficulties when visiting government offices:

- Government officers may be unavailable during designated working hours.
- Citizens often make unnecessary visits without knowing officer availability.
- There is limited transparency regarding officer attendance and availability.
- Reporting officer unavailability can be complicated or inaccessible.
- Citizens lack a convenient way to track complaints and their resolution.

JanDrishti aims to address these challenges through a unified digital governance ecosystem.

## 💡 Our Solution

JanDrishti provides a centralized platform where citizens can:

- Check government officer presence and availability.
- Explore government offices and their services.
- Report officers marked present but unavailable.
- Submit supporting evidence and track complaints.
- View accountability insights and office-level information.
- Access AI-powered assistance for government-related queries.

The platform also provides administrative tools to review reports, examine evidence, manage cases and monitor accountability.

---

## 🚀 Key Features

### 1. JanDrishti Live — Officer Presence & Availability
- Government office directory.
- Officer presence and attendance dashboard.
- Officer availability information.
- Office working hours and status updates.
- Before You Visit guidance.
- Office disruption and queue information.

### 2. JanDrishti Trust — Citizen Reporting & Accountability
- Citizen reporting of unavailable officers.
- GeoProof evidence-assisted reporting.
- Unique complaint and case tracking.
- Officer explanations and responses.
- Transparent case-status monitoring.
- Auditable case history and hash-chained timeline.

### 3. JanDrishti Intelligence — Governance Analytics
- Officer accountability scorecards.
- Office-level governance insights.
- Civic issue monitoring.
- Predictive advisories.
- Delay prediction and analytics.
- Data export and reporting.

### 4. JanDrishti Connect — Citizen Engagement
- Civic information and map interface.
- Citizen voice interaction.
- Notifications and updates.
- Accessibility features.
- Offline-lite information support.
- Privacy and data controls.

### 5. JanDrishti AI — Intelligent Government Assistance
- AI-powered government services assistant.
- Multilingual citizen assistance.
- Document intelligence.
- Application drafting assistance.
- Life-event-based guidance.
- AI-powered knowledge assistance.
- Voice interaction capabilities.

### 6. JanDrishti Command Centre — Administrative Oversight
- Governance overview dashboard.
- Citizen report verification queue.
- Case investigation and decision tools.
- Office disruption management.
- Workload monitoring.
- Administrative audit logs.

---

## 🧠 Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, Vite |
| Backend | Python, FastAPI |
| Database | SQLite |
| AI Integration | Google Gemini, Sarvam AI |
| Voice Technology | Piper TTS |
| API Communication | REST APIs |
| Version Control | Git & GitHub |

---

## 🏗️ Project Architecture

```text
JanDrishti/
│
├── backend/
│   ├── app/
│   │   ├── core/
│   │   ├── database/
│   │   ├── routers/
│   │   └── services/
│   ├── voices/
│   ├── .env.example
│   └── main.py
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   └── lib/
│   └── package.json
│
├── docs/
│
└── README.md
```

---

## ⚙️ Installation & Setup

### Prerequisites

- Python 3.10+
- Node.js and npm
- Git

### 1. Clone the repository

```bash
git clone https://github.com/CodeAlchemist-Abhi/JanDrishti.git
cd JanDrishti
```

### 2. Backend Setup

```powershell
cd backend

python -m venv .venv

.\.venv\Scripts\Activate.ps1

pip install -r requirements.txt
```

Create your environment file:

```powershell
Copy-Item .env.example .env
```

Configure the required API keys in `backend/.env` according to the environment configuration.

Start the backend:

```powershell
python -m uvicorn main:app --reload
```

Backend:

`http://127.0.0.1:8000`

API documentation:

`http://127.0.0.1:8000/docs`

### 3. Frontend Setup

Open a second terminal:

```powershell
cd frontend

npm install

npm run dev
```

Frontend:

`http://localhost:5173`

---

## 🔐 Transparency, Privacy & Accountability

JanDrishti is designed around responsible governance principles.

- Citizen reports are allegations until verified by authorised administrators.
- Missing attendance information is not automatically treated as confirmed absence.
- Officers can provide explanations for legitimate unavailability, including official meetings, field duty and authorised leave.
- Citizen evidence is treated as an integrity signal, not automatic proof of misconduct.
- Administrative decisions are recorded for accountability.
- Access to administrative functionality is role-controlled.
- Demo attendance records are simulated and are not connected to government biometric attendance systems.

**Important:** The current demonstration environment uses simulated attendance and demonstration records. Real government attendance integration requires authorised government-system access.

---

## 🌍 Vision

We envision a governance ecosystem where citizens do not have to make repeated unnecessary visits to government offices, where officer availability is more transparent, and where accountability is supported by verifiable records.

JanDrishti aims to transform the relationship between citizens and public institutions through technology, transparency and trust.

**Know Before You Visit. Report What You Experience. Track What Happens Next.**

---

## 👥 Team

**Team NYXORA**

Developed for **AGENTRON HACKATHON 2K26**

Track: Citizen Governance & Revenue  
Department: Real Time Governance  
Institution: VIIT, Visakhapatnam

---

## 📌 Project Status

JanDrishti is an evolving hackathon prototype. Features and integrations are being developed and validated progressively.

---

## 📄 License

This project is currently developed as a hackathon prototype. Please contact the project maintainers for permission before redistribution or commercial use.

---

<p align="center">
  <b>JAN DRISHTI 🇮🇳</b><br/>
  <i>Building a More Transparent and Accountable India.</i>
</p>
