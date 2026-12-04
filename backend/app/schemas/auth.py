from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    email: str
    password: str


class SetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)


class LoginResponse(BaseModel):
    message: str