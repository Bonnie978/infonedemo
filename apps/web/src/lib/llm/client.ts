import OpenAI from 'openai'

// DeepSeek 使用 OpenAI 兼容接口
const client = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
})

export default client

// 可用模型
export const MODELS = {
  chat: 'deepseek-chat',       // 通用对话（用于目标分解、报告生成）
  reasoner: 'deepseek-reasoner', // 深度推理
} as const
