# FastAPI backend container
FROM python:3.11-slim

# System deps (for Pillow and general networking)
RUN apt-get update && apt-get install -y --no-install-recommends \ 
    build-essential \ 
    libjpeg62-turbo-dev \ 
    zlib1g-dev \ 
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install python deps first (cache layer)
COPY backend/requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# Copy backend app
COPY backend /app

# Env
ENV PORT=5050
# FastAPI app path: app.main:app
EXPOSE 5050

# Run
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "5050"]
