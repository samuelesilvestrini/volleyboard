"""Add anonymous user feedback table.

Revision ID: 0003_add_feedback_table
Revises: 0002_add_query_indexes
Create Date: 2026-12-14 22:34:00
"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0003_add_feedback_table"
down_revision: str | Sequence[str] | None = "0002_add_query_indexes"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "feedback",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column(
            "category",
            sa.String(length=32),
            nullable=False,
            server_default="SUGGESTION",
        ),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("page_url", sa.String(length=500), nullable=True),
        sa.Column("contact", sa.String(length=200), nullable=True),
        sa.Column("user_agent", sa.String(length=300), nullable=True),
        sa.Column(
            "status",
            sa.String(length=24),
            nullable=False,
            server_default="NEW",
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_feedback_created_at", "feedback", ["created_at"], if_not_exists=True)
    op.create_index("ix_feedback_status", "feedback", ["status"], if_not_exists=True)


def downgrade() -> None:
    op.drop_index("ix_feedback_status", table_name="feedback", if_exists=True)
    op.drop_index("ix_feedback_created_at", table_name="feedback", if_exists=True)
    op.drop_table("feedback")
