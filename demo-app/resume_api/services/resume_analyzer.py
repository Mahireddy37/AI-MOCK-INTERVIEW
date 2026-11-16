from resume_api.schemas.resume import ResumeAnalysis
from resume_api.services.ai.base import LLMProvider
from resume_api.services.ai.json_utils import complete_structured
from resume_api.services.ai.prompts import SYSTEM_ANALYZER, resume_analysis_prompt


async def analyze_resume(provider: LLMProvider, resume_text: str) -> ResumeAnalysis:
    return await complete_structured(
        provider,
        SYSTEM_ANALYZER,
        resume_analysis_prompt(resume_text),
        ResumeAnalysis,
    )
