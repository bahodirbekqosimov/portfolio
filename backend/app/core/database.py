from collections.abc import AsyncIterator

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings

# Bazaga ulanishlar qayta ishlatiladi. Uzoq turib qolgan ulanishni baza yopib qo'yishi mumkin (restart, idle
# timeout). pre_ping uni berishdan oldin tekshiradi va yopilgan bo'lsa yangisini ochadi; recycle 30 daqiqadan
# eski ulanishni almashtiradi. Bularsiz o'sha so'rov 500 ("connection is closed") bilan tugardi.
engine = create_async_engine(settings.database_url, pool_pre_ping=True, pool_recycle=1800)

if engine.dialect.name == "sqlite":
    # SQLite foreign key'larni sukut bo'yicha tekshirmaydi; Postgres bilan bir xil ishlashi uchun yoqamiz.
    @event.listens_for(engine.sync_engine, "connect")
    def _enable_sqlite_fks(dbapi_connection, _record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def get_session() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session
