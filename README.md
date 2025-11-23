# 🚀 OdaklAI – AI-Powered Focus Tracking Web Application

## 📖 Overview
OdaklAI is an AI-powered focus measurement web application designed to help users improve their productivity.  
By using face detection through the webcam, the system analyzes whether the user is looking at the screen and automatically tracks focused time.

This project combines modern web technologies, face-api.js, and real-time tracking to produce daily focus reports in a simple and user-friendly interface.

---

## ✨ Features

### 🤖 AI-Powered Focus Detection
- Real-time face detection using **face-api.js**
- Determines whether the user is **focused or unfocused**
- Lightweight ML model for fast performance in the browser

### 🎥 Webcam Integration
- Runs directly in the browser using WebRTC  
- No installation or external software required  
- Starts instantly with user permission

### 📊 Real-Time Focus Tracking
- Tracks and logs focused minutes throughout the session  
- Displays live focus status on the screen  

### 📈 Daily Focus Reports
- Total session duration  
- Focused time in minutes  
- **Daily focus percentage**  
- Simple and easy-to-read summary

---

## 🛠 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | HTML, CSS, JavaScript |
| ML Model | face-api.js |
| Video | WebRTC (getUserMedia) |
| UI | TailwindCSS (optional) |
| Storage | LocalStorage (daily reports) |

/app
├── index.html # Main UI
├── script.js # Focus tracking & webcam logic
├── styles.css # Styling
├── models/ # face-api.js model files
└── assets/ # Images, icons


---

## ⚡ Installation & Setup

### 1. Clone the Repository
```bash
git clone https://github.com/.../odaklai.git
cd odaklai

---

## ⚡ Installation & Setup

### 1. Clone the Repository
```bash
git clone https://github.com/.../odaklai.git
cd odaklai
- tiny_face_detector_model
- face_landmark_68.tiny_model
- face_recognition.tiny_model
npx serve
python3 -m http.server 8000
http://localhost:8000
const detection = await faceapi
  .detectSingleFace(video)
  .withFaceLandmarks();

if (!detection) {
   status = "Unfocused";
} else {
   status = "Focused";
}focus_percentage = (focused_time / total_time) * 100
📅 Date: 23.11.2025
⏱ Total Session: 65 minutes
🎯 Focused Time: 41 minutes
📊 Focus 
---




