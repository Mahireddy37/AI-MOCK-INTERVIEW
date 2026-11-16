from resume_api.schemas.jd import JDAnalysis
from resume_api.services.ai.base import LLMProvider
from resume_api.services.ai.json_utils import complete_structured
from resume_api.services.ai.prompts import SYSTEM_ANALYZER, jd_analysis_prompt


async def analyze_jd(provider: LLMProvider, jd_text: str) -> JDAnalysis:
    return await complete_structured(
        provider,
        SYSTEM_ANALYZER,
        jd_analysis_prompt(jd_text),
        JDAnalysis,
    )
