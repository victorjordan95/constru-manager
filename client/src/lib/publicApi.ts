import axios from 'axios'
import { config } from '@/config/env'

export const publicApi = axios.create({
  baseURL: config.apiBaseUrl,
})
