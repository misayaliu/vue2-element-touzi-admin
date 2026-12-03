import request from '@/utils/axios'

export function getExchangeRates(refresh) {
  return request({
    url: '/api/exchange-rates',
    method: 'get',
    params: { refresh: !!refresh },
    timeout: 20000
  })
}

export function getExchangeRateHistory(currency, days) {
  return request({
    url: '/api/exchange-rates/history',
    method: 'get',
    params: { currency, days },
    timeout: 20000
  })
}
