const domains = {
  SG: 'shopee.sg', PH: 'shopee.ph', VN: 'shopee.vn', TH: 'shopee.co.th',
  ID: 'shopee.co.id', MY: 'shopee.com.my', TW: 'shopee.tw', BR: 'shopee.com.br',
  MX: 'shopee.com.mx', CO: 'shopee.com.co', CL: 'shopee.cl'
}

export function shopeeProductLink(region, shopId, itemId) {
  const domain = domains[String(region || '').toUpperCase()]
  if (!domain || !/^\d+$/.test(String(shopId)) || !/^\d+$/.test(String(itemId))) return ''
  return `https://${domain}/product/${shopId}/${itemId}`
}
