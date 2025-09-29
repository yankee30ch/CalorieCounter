# CalorieCam (FastAPI backend) – Photo → Calories

This repo is the FastAPI version of the CalorieCam starter. The mobile app (Expo) sends a food photo to the FastAPI server which uses Google Cloud Vision to guess foods, then Nutritionix for calories. UI displays **cal** (not "kcal").

## Structure
```
caloriecam-fastapi/
  backend/     # FastAPI server
  app/         # Expo React Native app
```

---

## Backend (FastAPI)

### Prereqs
- Python 3.10+
- Google Cloud Vision credentials (service account JSON)
- Nutritionix App ID + App Key

### Setup
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

pip install -r requirements.txt
cp .env.sample .env
# Put your service account key at backend/gcloud-service-account.json (or update the path in .env)
```

Edit `.env`:
```env
PORT=5050
NUTRITIONIX_APP_ID=YOUR_APP_ID
NUTRITIONIX_APP_KEY=YOUR_APP_KEY
GOOGLE_APPLICATION_CREDENTIALS=./gcloud-service-account.json
```

Run the server:
```bash
uvicorn app.main:app --host 0.0.0.0 --port 5050 --reload
```

**Endpoints**
- `POST /analyze` – JSON body: `{ "base64": "<image_base64>" }`
- `POST /analyze-upload` – multipart form file upload: field `image`

CORS is open for local dev.

---

## App (Expo)

```bash
cd ../app
npx expo install
npm start
```

- iOS simulator uses `http://localhost:5050`
- Android emulator uses `http://10.0.2.2:5050`
- Physical device: use your computer’s LAN IP

The app UI already shows **cal** everywhere.

---

## Notes & Next Steps
- Portion size from a single photo is an estimate; user adjusts grams.
- Improve later with two-photo flow, scale reference, or segmentation.
- Swap Nutritionix with USDA FoodData Central if desired.

MIT License.

---

## Run with Docker

Build and run the FastAPI backend in a container:

```bash
# From the repo root (caloriecam-fastapi)
cp backend/.env.sample backend/.env  # add your keys
# Place your Google service account key at backend/gcloud-service-account.json

docker compose up --build
```

- The API will be at `http://localhost:5050`.
- The container mounts `backend/gcloud-service-account.json` into `/app/gcloud-service-account.json`.
- On iOS simulator, the app can call `http://localhost:5050`.
- On Android emulator, use `http://10.0.2.2:5050` in `App.js`.
