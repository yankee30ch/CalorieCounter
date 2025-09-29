import base64
import io
import os
from typing import List, Optional

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from PIL import Image

import requests
from google.cloud import vision

load_dotenv()

PORT = int(os.getenv("PORT", "5050"))
NUTRITIONIX_APP_ID = os.getenv("NUTRITIONIX_APP_ID")
NUTRITIONIX_APP_KEY = os.getenv("NUTRITIONIX_APP_KEY")

# Initialize Google Vision client (honors GOOGLE_APPLICATION_CREDENTIALS env var)
vision_client = vision.ImageAnnotatorClient()

app = FastAPI(title="CalorieCam FastAPI")

# Open CORS for dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

FOOD_HINTS = [
    'pizza','burger','hamburger','hot dog','sandwich','salad','pasta','spaghetti','noodles','sushi','steak','chicken','fried chicken','egg','omelette','bacon','sausage','pancake','waffle','cereal','yogurt','ice cream','cake','cookie','brownie','donut','bagel','rice','burrito','taco','quesadilla','guacamole','fries','potato','apple','banana','orange','strawberry','blueberry','grape','watermelon','pineapple','broccoli','carrot','tomato','avocado','cheese','fish','shrimp','salmon','tuna','tofu','lentils','beans','chili','soup','ramen','dumpling'
]

def _resize_to_jpeg(content: bytes, max_size: int = 1024, quality: int = 85) -> bytes:
    img = Image.open(io.BytesIO(content))
    img = img.convert("RGB")
    img.thumbnail((max_size, max_size))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    return buf.getvalue()

def _looks_like_food(label: str) -> bool:
    l = label.lower()
    return any(h in l for h in FOOD_HINTS)

def _detect_food_labels(image_bytes: bytes):
    response = vision_client.label_detection(image={"content": image_bytes})
    if response.error.message:
        raise RuntimeError(response.error.message)
    labels = [
        {"description": l.description, "score": l.score}
        for l in response.label_annotations or []
        if l.score is not None and l.score >= 0.6
    ]
    foodish = [l for l in labels if _looks_like_food(l["description"])]
    return (foodish or labels)[:5]

def _nutritionix_lookup(query: str) -> Optional[dict]:
    if not (NUTRITIONIX_APP_ID and NUTRITIONIX_APP_KEY):
        return None
    url = "https://trackapi.nutritionix.com/v2/natural/nutrients"
    headers = {
        "x-app-id": NUTRITIONIX_APP_ID,
        "x-app-key": NUTRITIONIX_APP_KEY,
        "Content-Type": "application/json",
    }
    try:
        r = requests.post(url, json={"query": query}, headers=headers, timeout=15)
        r.raise_for_status()
        data = r.json()
        foods = data.get("foods") or []
        if not foods:
            return None
        f = foods[0]
        if f.get("nf_calories") and f.get("serving_weight_grams"):
            kcal_per_100g = (f["nf_calories"] / f["serving_weight_grams"]) * 100
        else:
            kcal_per_100g = None
        return {
            "name": f.get("food_name") or query,
            "servingQty": f.get("serving_qty"),
            "servingUnit": f.get("serving_unit"),
            "servingWeightG": f.get("serving_weight_grams"),
            "caloriesPerServing": f.get("nf_calories"),
            "kcalPer100g": round(kcal_per_100g) if kcal_per_100g else None,
        }
    except Exception:
        return None

class AnalyzeRequest(BaseModel):
    base64: str

class ItemOut(BaseModel):
    name: str
    confidence: float
    kcalPer100g: Optional[int]
    defaultGrams: int

class AnalyzeResponse(BaseModel):
    items: List[ItemOut]

@app.post("/analyze", response_model=AnalyzeResponse)
def analyze(req: AnalyzeRequest):
    try:
        raw = base64.b64decode(req.base64)
        img = _resize_to_jpeg(raw)
        labels = _detect_food_labels(img)
        items = []
        for l in labels:
            n = _nutritionix_lookup(l["description"])
            items.append({
                "name": (n["name"] if n else l["description"]),
                "confidence": l["score"],
                "kcalPer100g": (n["kcalPer100g"] if n and n.get("kcalPer100g") is not None else 160),
                "defaultGrams": 150,
            })
        return {"items": items}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {e}")

@app.post("/analyze-upload", response_model=AnalyzeResponse)
async def analyze_upload(image: UploadFile = File(...)):
    try:
        content = await image.read()
        img = _resize_to_jpeg(content)
        labels = _detect_food_labels(img)
        items = []
        for l in labels:
            n = _nutritionix_lookup(l["description"])
            items.append({
                "name": (n["name"] if n else l["description"]),
                "confidence": l["score"],
                "kcalPer100g": (n["kcalPer100g"] if n and n.get("kcalPer100g") is not None else 160),
                "defaultGrams": 150,
            })
        return {"items": items}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {e}")
