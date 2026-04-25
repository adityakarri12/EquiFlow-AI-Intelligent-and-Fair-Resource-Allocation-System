from fastapi import FastAPI
from fastapi import Request
from fastapi.responses import Response
from fastapi.middleware.cors import CORSMiddleware
import os
from backend.routers import auth, allocation, analytics, simulation, data_manager

app = FastAPI(
    title="EquiFlow AI API",
    description="Intelligent and Fair Resource Allocation System API",
    version="1.0.0"
)

# Allow CORS for frontend (configurable for safer deployment)
raw_origins = os.getenv("EQUIFLOW_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def secure_headers(request: Request, call_next):
    response: Response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response

app.include_router(auth.router, prefix="/api/auth", tags=["Auth"])
app.include_router(allocation.router, prefix="/api/allocation", tags=["Allocation Models"])
app.include_router(analytics.router, prefix="/api/analytics", tags=["Analytics"])
app.include_router(simulation.router, prefix="/api/simulation", tags=["Simulation"])

app.include_router(data_manager.router, prefix="/api/data", tags=["Data Processing"])

@app.get("/")
def root():
    return {"message": "Welcome to EquiFlow AI API"}
