// Reads optional API keys from the environment.
// Every key is optional: the app must start and work without any of them.
export const config = {
  port: Number(process.env.PORT) || 3000,
  wisprApiKey: process.env.WISPR_API_KEY || '',
  llmApiKey: process.env.LLM_API_KEY || '',
  llmBaseUrl: process.env.LLM_BASE_URL || 'https://api.openai.com/v1',
  llmModel: process.env.LLM_MODEL || 'gpt-4o-mini',
};

export const engines = () => ({
  speech: config.wisprApiKey ? 'wispr' : 'browser',        // browser = Chrome speech recognition, no key
  understanding: config.llmApiKey ? 'ai+builtin' : 'builtin', // built-in engine is always the fallback
  wispr: Boolean(config.wisprApiKey),
  ai: Boolean(config.llmApiKey),
});
