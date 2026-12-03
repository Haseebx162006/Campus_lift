from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.ext.declarative import declarative_base
from dotenv import load_dotenv
import os

load_dotenv()
Base = declarative_base()

engine = create_engine(
    os.getenv("DATABASE_URL")
)


local_session = sessionmaker(
    autoflush=False,
    autocommit=False,
    bind=engine,
    pool_pre_ping=True
)



def get_db():
    db= local_session()

    try:
        yield db
    finally:
        db.close()
    