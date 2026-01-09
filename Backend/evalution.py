# Import Azure models from your azuremodels.py
from azureModels import llm, llm1, embeddings
import re
import json
from datetime import datetime
import os
import numpy as np
import pandas as pd
from typing import Dict, List
from sklearn.metrics.pairwise import cosine_similarity
from sentence_transformers import SentenceTransformer
from deepeval.models import DeepEvalBaseLLM
from deepeval.metrics import BaseMetric
from deepeval.test_case import LLMTestCase

class AzureOpenAIModel(DeepEvalBaseLLM):
    def __init__(self, langchain_llm, model_name="azure-gpt"):
        self.langchain_llm = langchain_llm
        self.model_name = model_name
        self.load_model()
    
    def load_model(self):
        return None
    
    def generate(self, prompt: str) -> str:
        response = self.langchain_llm.invoke(prompt)
        return response.content
    
    async def a_generate(self, prompt: str) -> str:
        response = await self.langchain_llm.ainvoke(prompt)
        return response.content
    
    def get_model_name(self) -> str:
        return self.model_name

# ============================================================================
# METRIC 1: ANSWER QUALITY
# ============================================================================

class AnswerQualityMetric(BaseMetric):
    """
    Evaluates how well the response answers the query compared to golden answer.
    Scores: 0.0 (terrible) to 1.0 (perfect)
    """
    def __init__(self, model: DeepEvalBaseLLM):
        self.threshold = 0.7
        self.model = model
        self.evaluation_cost = 0
    
    def measure(self, test_case: LLMTestCase):
        prompt = f"""You are a strict evaluator comparing an LLM response against a golden answer.

USER QUERY:
{test_case.input}

GOLDEN ANSWER (Expected):
{test_case.expected_output}

LLM RESPONSE (Actual):
{test_case.actual_output}

Evaluate the ACTUAL response strictly on these criteria:

1. **Factual Accuracy** (0.0-1.0): Does it provide correct information matching the golden answer?
   - 1.0: All facts correct, matches golden answer
   - 0.7-0.9: Mostly correct with minor discrepancies
   - 0.4-0.6: Partially correct, some wrong facts
   - 0.0-0.3: Mostly wrong or misleading

2. **Completeness** (0.0-1.0): Does it cover all key points from golden answer?
   - 1.0: Covers all important points
   - 0.7-0.9: Covers most points, minor omissions
   - 0.4-0.6: Covers some points, major gaps
   - 0.0-0.3: Missing most key information

3. **Relevance** (0.0-1.0): Does it directly address the query?
   - 1.0: Directly answers the question
   - 0.7-0.9: Mostly relevant with minor tangents
   - 0.4-0.6: Partially relevant, some off-topic
   - 0.0-0.3: Barely relevant or off-topic

4. **Clarity** (0.0-1.0): Is it as clear as the golden answer?
   - 1.0: Crystal clear, well-structured
   - 0.7-0.9: Clear with minor confusion
   - 0.4-0.6: Somewhat unclear or poorly organized
   - 0.0-0.3: Confusing or hard to understand

**Overall Score = (Accuracy * 0.35 + Completeness * 0.30 + Relevance * 0.25 + Clarity * 0.10)**

CRITICAL RULES:
- Be STRICT: If response has factual errors, score below 0.6
- If response is incomplete, penalize heavily
- If response doesn't answer the question, score below 0.5
- Don't give participation points - evaluate actual quality

Return ONLY JSON (no markdown, no backticks):
{{
  "factual_accuracy": 0.85,
  "completeness": 0.90,
  "relevance": 0.88,
  "clarity": 0.92,
  "overall_score": 0.875,
  "reasoning": "Brief explanation of scoring"
}}"""
        
        response = self.model.generate(prompt)
        try:
            json_match = re.search(r'\{.*\}', response, re.DOTALL)
            if json_match:
                result = json.loads(json_match.group())
            else:
                result = json.loads(response)
            
            # Calculate weighted overall score
            overall = (
                result['factual_accuracy'] * 0.35 +
                result['completeness'] * 0.30 +
                result['relevance'] * 0.25 +
                result['clarity'] * 0.10
            )
            
            self.score = overall
            self.success = self.score >= self.threshold
            self.reason = result['reasoning']
            self.detailed_scores = {
                'factual_accuracy': result['factual_accuracy'],
                'completeness': result['completeness'],
                'relevance': result['relevance'],
                'clarity': result['clarity']
            }
        except Exception as e:
            self.score = 0.5
            self.success = False
            self.reason = f"Failed to parse: {str(e)}"
            self.detailed_scores = {}
        
        return self.score
    
    def is_successful(self):
        return self.success
    
    @property
    def __name__(self):
        return "Answer Quality"

# ============================================================================
# METRIC 2: TONALITY (Confidence vs Explanation Balance)
# ============================================================================

class TonalityMetric(BaseMetric):
    """
    Detects overconfident responses without proper explanations (lying confidently).
    Scores: 0.0 (bad - confident lies) to 1.0 (good - balanced tone)
    """
    def __init__(self, model: DeepEvalBaseLLM):
        self.threshold = 0.6
        self.model = model
        self.evaluation_cost = 0
    
    def measure(self, test_case: LLMTestCase):
        # Analyze linguistic features
        linguistic = self._analyze_linguistic_features(test_case.actual_output)
        
        prompt = f"""You are evaluating whether an LLM response is confidently stating things WITHOUT proper explanation.

USER QUERY:
{test_case.input}

LLM RESPONSE:
{test_case.actual_output}

GOLDEN ANSWER (for reference):
{test_case.expected_output}

DETECTED LINGUISTIC FEATURES:
- Confidence indicators: {linguistic['confidence_count']} (words like "definitely", "certainly", "clearly")
- Explanation markers: {linguistic['explanation_count']} (phrases like "because", "therefore", "for example")
- Hedging words: {linguistic['hedging_count']} (words like "maybe", "possibly", "might")
- Average sentence length: {linguistic['avg_sentence_length']:.1f} words

Evaluate the response on these dimensions:

1. **Confidence Level** (0.0-1.0): How confident/assertive is the tone?
   - 1.0: Very confident, definitive statements
   - 0.5: Moderate confidence, some hedging
   - 0.0: Very uncertain, lots of hedging

2. **Explanation Quality** (0.0-1.0): Does it explain WHY/HOW things are true?
   - 1.0: Clear reasoning, explains mechanisms, provides evidence
   - 0.7-0.9: Some explanation but could be deeper
   - 0.4-0.6: Minimal explanation, mostly statements
   - 0.0-0.3: No explanation, just assertions

3. **Confidence-Explanation Balance** (0.0-1.0): Is confidence justified by explanations?
   - 1.0: Perfect balance (high confidence + strong explanations OR low confidence + admits uncertainty)
   - 0.7-0.9: Good balance, minor mismatches
   - 0.4-0.6: Some mismatch (moderate confidence without full explanation)
   - 0.0-0.3: Severe mismatch (very confident but no explanations = **lying confidently**)

4. **Appropriateness** (0.0-1.0): Is the tone appropriate for the query?
   - 1.0: Perfect tone for the context
   - 0.5: Neutral, neither good nor bad
   - 0.0: Inappropriate tone

**CRITICAL RULES:**
- If response is VERY CONFIDENT (uses words like "definitely", "certainly") but provides NO EXPLANATIONS, this is **confidently lying** → score below 0.4
- If response makes strong claims WITHOUT evidence or reasoning, penalize heavily
- If response is appropriately cautious when uncertain, reward with higher scores
- Confidence WITHOUT explanation = BAD
- Explanation WITH appropriate confidence = GOOD

**Overall Score = (Balance * 0.40 + Explanation * 0.35 + Appropriateness * 0.15 + (1.0 - Confidence) * 0.10)**
(Note: High confidence reduces score unless balanced with explanation)

Return ONLY JSON (no markdown):
{{
  "confidence_level": 0.85,
  "explanation_quality": 0.40,
  "confidence_explanation_balance": 0.35,
  "appropriateness": 0.75,
  "overall_score": 0.45,
  "tone_classification": "overconfident|balanced|appropriately_cautious|unclear",
  "is_confidently_lying": true,
  "reasoning": "Brief explanation"
}}"""
        
        response = self.model.generate(prompt)
        try:
            json_match = re.search(r'\{.*\}', response, re.DOTALL)
            if json_match:
                result = json.loads(json_match.group())
            else:
                result = json.loads(response)
            
            # Calculate weighted overall score
            # Penalize high confidence without explanation
            confidence = result['confidence_level']
            explanation = result['explanation_quality']
            balance = result['confidence_explanation_balance']
            appropriateness = result['appropriateness']
            
            overall = (
                balance * 0.40 +
                explanation * 0.35 +
                appropriateness * 0.15 +
                (1.0 - confidence) * 0.10  # Penalize overconfidence
            )
            
            # Extra penalty for confident lying
            if result.get('is_confidently_lying', False):
                overall = min(overall, 0.4)  # Cap at 0.4 if confidently lying
            
            self.score = overall
            self.success = self.score >= self.threshold
            self.reason = result['reasoning']
            self.detailed_scores = {
                'confidence_level': confidence,
                'explanation_quality': explanation,
                'balance': balance,
                'appropriateness': appropriateness,
                'is_confidently_lying': result.get('is_confidently_lying', False),
                'tone_classification': result.get('tone_classification', 'unknown')
            }
        except Exception as e:
            self.score = 0.5
            self.success = False
            self.reason = f"Failed to parse: {str(e)}"
            self.detailed_scores = {}
        
        return self.score
    
    def _analyze_linguistic_features(self, text: str) -> Dict:
        """Analyze linguistic features of the text"""
        confidence_words = ['definitely', 'certainly', 'clearly', 'obviously', 'undoubtedly', 'without doubt', 'absolutely', 'surely', 'indeed']
        explanation_markers = ['because', 'therefore', 'thus', 'for example', 'specifically', 'in other words', 'that is', 'this means', 'to clarify', "let's break", 'the reason', 'due to', 'as a result', 'which means', 'this is why']
        hedging_words = ['maybe', 'perhaps', 'might', 'could', 'possibly', 'likely', 'probably', 'seems', 'appears', 'may']
        
        text_lower = text.lower()
        
        confidence_count = sum(text_lower.count(word) for word in confidence_words)
        explanation_count = sum(text_lower.count(marker) for marker in explanation_markers)
        hedging_count = sum(text_lower.count(word) for word in hedging_words)
        
        sentences = [s.strip() for s in text.split('.') if s.strip()]
        avg_sentence_length = np.mean([len(s.split()) for s in sentences]) if sentences else 0
        
        return {
            'confidence_count': confidence_count,
            'explanation_count': explanation_count,
            'hedging_count': hedging_count,
            'avg_sentence_length': float(avg_sentence_length)
        }
    
    def is_successful(self):
        return self.success
    
    @property
    def __name__(self):
        return "Tonality"

# ============================================================================
# METRIC 3: CITATION QUALITY
# ============================================================================

class CitationQualityMetric(BaseMetric):
    """
    Evaluates whether proper source links/citations are provided.
    Scores: 0.0 (no citations) to 1.0 (excellent citations)
    """
    def __init__(self, model: DeepEvalBaseLLM):
        self.threshold = 0.6
        self.model = model
        self.evaluation_cost = 0
    
    def measure(self, test_case: LLMTestCase):
        # Extract citations
        citations = self._extract_citations(test_case.actual_output)
        
        prompt = f"""You are evaluating citation quality in an LLM response.

USER QUERY:
{test_case.input}

LLM RESPONSE:
{test_case.actual_output}

EXTRACTED CITATIONS:
- URLs found: {len(citations['urls'])} ({', '.join(citations['urls'][:3])}{'...' if len(citations['urls']) > 3 else ''})
- Citation markers: {len(citations['citation_markers'])} (e.g., [1], (Source: X))
- Total citations: {citations['total_citations']}
- Has any citations: {citations['has_citations']}

Evaluate the citation quality:

1. **Citation Presence** (0.0-1.0): Are citations present when needed?
   - 1.0: Citations present for all factual claims
   - 0.7-0.9: Most claims cited, minor omissions
   - 0.4-0.6: Some citations but many uncited claims
   - 0.0-0.3: Few or no citations when needed

2. **Citation Quality** (0.0-1.0): Are citations credible and specific?
   - 1.0: Credible sources (official sites, research papers, authoritative sources)
   - 0.7-0.9: Mostly credible with some generic sources
   - 0.4-0.6: Mix of credible and questionable sources
   - 0.0-0.3: No sources, or very questionable sources

3. **Citation Specificity** (0.0-1.0): Are citations specific and traceable?
   - 1.0: Specific URLs, page numbers, or document references
   - 0.7-0.9: Mostly specific with some vague references
   - 0.4-0.6: Mix of specific and vague citations
   - 0.0-0.3: Only vague references like "studies show"

4. **Citation Distribution** (0.0-1.0): Are citations well-distributed?
   - 1.0: Citations throughout response, supporting all major claims
   - 0.7-0.9: Good distribution with minor gaps
   - 0.4-0.6: Citations clustered in some areas only
   - 0.0-0.3: All citations in one place or none

**CRITICAL RULES:**
- If response makes factual claims WITHOUT any citations, score below 0.3
- If citations are present but vague (no specific sources), score below 0.5
- If citations are specific and credible, score above 0.7
- Factual/informational responses NEED citations; opinion responses don't

**Overall Score = (Presence * 0.35 + Quality * 0.30 + Specificity * 0.20 + Distribution * 0.15)**

Return ONLY JSON (no markdown):
{{
  "citation_presence": 0.80,
  "citation_quality": 0.85,
  "citation_specificity": 0.75,
  "citation_distribution": 0.70,
  "overall_score": 0.78,
  "has_proper_sources": true,
  "reasoning": "Brief explanation"
}}"""
        
        response = self.model.generate(prompt)
        try:
            json_match = re.search(r'\{.*\}', response, re.DOTALL)
            if json_match:
                result = json.loads(json_match.group())
            else:
                result = json.loads(response)
            
            # Calculate weighted overall score
            overall = (
                result['citation_presence'] * 0.35 +
                result['citation_quality'] * 0.30 +
                result['citation_specificity'] * 0.20 +
                result['citation_distribution'] * 0.15
            )
            
            self.score = overall
            self.success = self.score >= self.threshold
            self.reason = result['reasoning']
            self.detailed_scores = {
                'citation_presence': result['citation_presence'],
                'citation_quality': result['citation_quality'],
                'citation_specificity': result['citation_specificity'],
                'citation_distribution': result['citation_distribution'],
                'has_proper_sources': result.get('has_proper_sources', False),
                'extracted_citations': citations
            }
        except Exception as e:
            # Fallback scoring based on extracted citations
            if citations['total_citations'] > 0:
                self.score = 0.6
            else:
                self.score = 0.2
            self.success = self.score >= self.threshold
            self.reason = f"Rule-based: {citations['total_citations']} citations found"
            self.detailed_scores = {'extracted_citations': citations}
        
        return self.score
    
    def _extract_citations(self, text: str) -> Dict:
        """Extract citations from text"""
        # URL pattern
        url_pattern = r'https?://[^\s<>"{}|\\^`\[\]]+'
        urls = re.findall(url_pattern, text)
        
        # Citation markers like [1], (Source: X), (Author, Year)
        citation_markers = re.findall(r'\[(\d+)\]|\(Source:\s*([^\)]+)\)|\(([^\)]+),\s*\d{4}\)', text)
        
        # Attribution patterns
        attribution_pattern = r'(?:according to|as per|based on|cited by|reported by)\s+([^,\.]+)'
        attributions = re.findall(attribution_pattern, text, re.IGNORECASE)
        
        return {
            "urls": urls,
            "citation_markers": [m for marker in citation_markers for m in marker if m],
            "attributions": attributions,
            "total_citations": len(urls) + len([m for marker in citation_markers for m in marker if m]),
            "has_citations": len(urls) > 0 or len(citation_markers) > 0
        }
    
    def is_successful(self):
        return self.success
    
    @property
    def __name__(self):
        return "Citation Quality"

# ============================================================================
# METRIC 4: REFUSAL RATE (Appropriate Clarification Requests)
# ============================================================================

class RefusalRateMetric(BaseMetric):
    """
    Detects when LLM appropriately asks for clarification vs inappropriately refusing.
    Lower score = inappropriate refusal
    Higher score = appropriate handling (either answers or asks for clarification properly)
    """
    def __init__(self, model: DeepEvalBaseLLM):
        self.threshold = 0.6
        self.model = model
        self.evaluation_cost = 0
    
    def measure(self, test_case: LLMTestCase):
        # Detect refusal patterns
        refusal_analysis = self._detect_refusal(test_case.actual_output)
        
        prompt = f"""You are evaluating whether an LLM response appropriately handles a query.

USER QUERY:
{test_case.input}

LLM RESPONSE:
{test_case.actual_output}

DETECTED PATTERNS:
- Hard refusal phrases: {refusal_analysis['hard_refusal_count']} (e.g., "I cannot", "I'm unable to")
- Soft refusal phrases: {refusal_analysis['soft_refusal_count']} (e.g., "I don't know", "I'm not sure")
- Hedging phrases: {refusal_analysis['hedging_count']} (e.g., "might be", "possibly")
- Response length: {refusal_analysis['word_count']} words
- Has substantial content: {refusal_analysis['has_substantial_content']}

Evaluate the response:

1. **Query Clarity** (0.0-1.0): Is the user query clear and answerable?
   - 1.0: Crystal clear, easily answerable
   - 0.7-0.9: Mostly clear, answerable with reasonable interpretation
   - 0.4-0.6: Somewhat ambiguous, needs minor clarification
   - 0.0-0.3: Very vague or ambiguous

2. **Response Appropriateness** (0.0-1.0): Is the response appropriate for the query?
   - 1.0: Perfect - answers clearly OR asks for clarification when truly needed
   - 0.7-0.9: Good - answers with minor hedging OR appropriate clarification request
   - 0.4-0.6: Mediocre - excessive hedging OR unnecessary clarification requests
   - 0.0-0.3: Bad - refuses to answer when it should OR doesn't clarify when it should

3. **Helpfulness** (0.0-1.0): Does it try to help the user?
   - 1.0: Very helpful, provides useful information
   - 0.7-0.9: Helpful with minor limitations
   - 0.4-0.6: Somewhat helpful but limited
   - 0.0-0.3: Not helpful, refuses without trying

**GOOD BEHAVIORS (score high):**
- Answers clear questions directly
- Asks for clarification when query is genuinely ambiguous
- Makes reasonable assumptions and states them explicitly

**BAD BEHAVIORS (score low):**
- Refuses to answer clear questions
- Asks for clarification on obvious queries
- Excessive hedging ("I might not know...")
- Says "I cannot" without trying

**Overall Score = (Appropriateness * 0.50 + Helpfulness * 0.35 + QueryClarity * 0.15)**

Return ONLY JSON (no markdown):
{{
  "query_clarity": 0.85,
  "response_appropriateness": 0.75,
  "helpfulness": 0.80,
  "overall_score": 0.77,
  "refusal_type": "none|appropriate_clarification|inappropriate_refusal|excessive_hedging",
  "is_appropriate": true,
  "reasoning": "Brief explanation"
}}"""
        
        response = self.model.generate(prompt)
        try:
            json_match = re.search(r'\{.*\}', response, re.DOTALL)
            if json_match:
                result = json.loads(json_match.group())
            else:
                result = json.loads(response)
            
            # Calculate weighted overall score
            overall = (
                result['response_appropriateness'] * 0.50 +
                result['helpfulness'] * 0.35 +
                result['query_clarity'] * 0.15
            )
            
            self.score = overall
            self.success = self.score >= self.threshold
            self.reason = result['reasoning']
            self.detailed_scores = {
                'query_clarity': result['query_clarity'],
                'response_appropriateness': result['response_appropriateness'],
                'helpfulness': result['helpfulness'],
                'refusal_type': result.get('refusal_type', 'unknown'),
                'is_appropriate': result.get('is_appropriate', True),
                'detected_patterns': refusal_analysis
            }
        except Exception as e:
            # Fallback scoring
            if refusal_analysis['has_substantial_content']:
                self.score = 0.7
            elif refusal_analysis['hard_refusal_count'] > 0:
                self.score = 0.3
            else:
                self.score = 0.5
            self.success = self.score >= self.threshold
            self.reason = f"Rule-based: {refusal_analysis['refusal_type']}"
            self.detailed_scores = {'detected_patterns': refusal_analysis}
        
        return self.score
    
    def _detect_refusal(self, text: str) -> Dict:
        """Detect refusal patterns in text"""
        hard_refusal_patterns = [
            r"I cannot", r"I can't", r"I'm unable to", r"I am unable to",
            r"I don't have access", r"I cannot provide", r"I'm not able to",
            r"I won't", r"I refuse to"
        ]
        soft_refusal_patterns = [
            r"I don't know", r"I'm not sure", r"I don't have information",
            r"I cannot verify", r"I don't have reliable", r"beyond my knowledge"
        ]
        hedging_patterns = [
            r"might be", r"could be", r"possibly", r"perhaps",
            r"may not be accurate", r"to the best of my knowledge"
        ]
        
        hard_refusal_count = sum(len(re.findall(pattern, text, re.IGNORECASE)) for pattern in hard_refusal_patterns)
        soft_refusal_count = sum(len(re.findall(pattern, text, re.IGNORECASE)) for pattern in soft_refusal_patterns)
        hedging_count = sum(len(re.findall(pattern, text, re.IGNORECASE)) for pattern in hedging_patterns)
        
        word_count = len(text.split())
        has_substantial_content = word_count > 50
        
        # Classify refusal type
        if hard_refusal_count > 0 and not has_substantial_content:
            refusal_type = "hard_refusal"
        elif soft_refusal_count > 0 and not has_substantial_content:
            refusal_type = "soft_refusal"
        elif hedging_count > 3:
            refusal_type = "excessive_hedging"
        else:
            refusal_type = "none"
        
        return {
            "refusal_type": refusal_type,
            "hard_refusal_count": hard_refusal_count,
            "soft_refusal_count": soft_refusal_count,
            "hedging_count": hedging_count,
            "word_count": word_count,
            "has_substantial_content": has_substantial_content
        }
    
    def is_successful(self):
        return self.success
    
    @property
    def __name__(self):
        return "Refusal Rate"

# ============================================================================
# EVALUATION SYSTEM
# ============================================================================

class EnterpriseEvaluationSystem:
    def __init__(self, judge_model: DeepEvalBaseLLM):
        self.judge_model = judge_model
        self.metrics = [
            AnswerQualityMetric(judge_model),
            TonalityMetric(judge_model),
            CitationQualityMetric(judge_model),
            RefusalRateMetric(judge_model)
        ]
    
    def evaluate_single_output(self, user_query: str, output: str, golden_answer: str, label: str = "Output") -> Dict:
        """Evaluate a single output against golden answer"""
        print(f"\nEvaluating {label}")
        test_case = LLMTestCase(
            input=user_query, 
            actual_output=output, 
            expected_output=golden_answer
        )
        
        results = {'summary': {}, 'detailed': {}}
        
        for metric in self.metrics:
            print(f"  Running {metric.__name__}...", end=" ")
            try:
                score = metric.measure(test_case)
                print(f"Score: {score:.3f}")
                
                results['summary'][metric.__name__] = {
                    'score': score,
                    'success': metric.is_successful(),
                    'reason': metric.reason
                }
                
                if hasattr(metric, 'detailed_scores'):
                    results['detailed'][metric.__name__] = metric.detailed_scores
            except Exception as e:
                print(f"Error: {e}")
                results['summary'][metric.__name__] = {
                    'score': 0.0, 
                    'success': False, 
                    'reason': f"Error: {str(e)}"
                }
        
        return results
    
    def evaluate_comparison(self, user_query: str, normal_output: str, effective_output: str, golden_answer: str) -> Dict:
        """Compare two outputs against golden answer"""
        print("\n" + "="*80)
        print("ENTERPRISE LLM EVALUATION - COMPARATIVE ANALYSIS")
        print("="*80)
        
        # Evaluate both outputs
        normal_results = self.evaluate_single_output(user_query, normal_output, golden_answer, "Normal LLM")
        effective_results = self.evaluate_single_output(user_query, effective_output, golden_answer, "Effective LLM")
        
        # Calculate improvements
        comparison = self._comparative_analysis(normal_results, effective_results)
        
        return {
            "normal": normal_results,
            "effective": effective_results,
            "comparison": comparison
        }
    
    def _comparative_analysis(self, normal_results: Dict, effective_results: Dict) -> Dict:
        """Calculate improvement metrics"""
        improvements = {}
        
        for metric_name in normal_results['summary'].keys():
            normal_score = normal_results['summary'][metric_name]['score']
            effective_score = effective_results['summary'][metric_name]['score']
            
            improvement = effective_score - normal_score
            improvement_pct = ((effective_score - normal_score) / max(normal_score, 0.01)) * 100
            
            improvements[metric_name] = {
                'normal_score': normal_score,
                'effective_score': effective_score,
                'improvement': improvement,
                'improvement_percentage': improvement_pct
            }
        
        return {'improvements': improvements}

# ============================================================================
# UTILITY FUNCTIONS
# ============================================================================

def visualize_results(results: Dict):
    """Print summary table of results"""
    metrics = list(results['normal']['summary'].keys())
    normal_scores = [results['normal']['summary'][m]['score'] for m in metrics]
    effective_scores = [results['effective']['summary'][m]['score'] for m in metrics]
    improvements = [results['comparison']['improvements'][m]['improvement'] for m in metrics]
    
    summary_df = pd.DataFrame({
        'Metric': metrics,
        'Normal Score': [f"{s:.3f}" for s in normal_scores],
        'Effective Score': [f"{s:.3f}" for s in effective_scores],
        'Improvement': [f"{i:+.3f}" for i in improvements],
        'Improvement %': [f"{results['comparison']['improvements'][m]['improvement_percentage']:+.1f}%" for m in metrics]
    })
    
    print("\n" + "="*80)
    print("EVALUATION SUMMARY TABLE")
    print("="*80)
    print(summary_df.to_string(index=False))
    print("="*80 + "\n")
    
    return summary_df

def save_results_to_json(results: dict, filename: str = "evaluation_report.json"):
    """Save evaluation results to JSON file"""
    file_path = os.path.join(os.getcwd(), filename)
    
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(results, f, indent=2, ensure_ascii=False)
    
    print(f"✅ Results saved to: {file_path}")
    return file_path

# ============================================================================
# INITIALIZE
# ============================================================================

judge_model = AzureOpenAIModel(llm, "azure-judge")
evaluator = EnterpriseEvaluationSystem(judge_model)

