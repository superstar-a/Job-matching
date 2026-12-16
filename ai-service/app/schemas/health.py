from pydantic import BaseModel


class LivenessResponse(BaseModel):
    status: str
    service: str
    version: str


class ReadinessResponse(BaseModel):
    status: str
    service: str
    model_name: str
    model_version: str
    model_mode: str
