import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()
Base = declarative_base()

engine = create_engine(
    os.getenv("DATABASE_URL"),
    pool_pre_ping=True,
)


local_session = sessionmaker(
    autoflush=False,
    autocommit=False,
    bind=engine,
)


def get_db():
    """
    Provide a database session for each FastAPI request and ensure it closes
    after the request finishes.
    """
    db = local_session()
    try:
        yield db
    finally:
        db.close()
