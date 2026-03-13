import OpenAI from 'openai'
import { getConfig } from '@/lib/config'

const cfg = getConfig()

const client = new OpenAI({
  apiKey: cfg.llm.deepseek.api_key,
  baseURL: cfg.llm.deepseek.base_url,
})

export default client

export const MODELS = {
  chat: cfg.llm.deepseek.model,
} as const
