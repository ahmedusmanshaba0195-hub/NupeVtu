const GEO_BASE_URL = "https://geodnatech.com/api";

const NETWORKS = Object.freeze({
  MTN: { geodnatechId: 1, swiftDataId: 1 },
  GLO: { geodnatechId: 2, swiftDataId: 3 },
  "9MOBILE": { geodnatechId: 3, swiftDataId: 4 },
  AIRTEL: { geodnatechId: 4, swiftDataId: 2 }
});

function getGeoNatechConfig() {
  const apiKey = String(process.env.GEODNATECH_API_KEY || "").trim();
  return {
    configured: Boolean(apiKey),
    apiKey,
    baseUrl: GEO_BASE_URL
  };
}

function getGeoNatechNetwork(network) {
  const key = String(network || "").trim().toUpperCase();
  return NETWORKS[key] || null;
}

async function purchaseData({ network, phone, planId }) {
  const config = getGeoNatechConfig();
  if (!config.configured) {
    const error = new Error("GeoNatech API key is not configured on the backend.");
    error.code = "PROVIDER_NOT_CONFIGURED";
    throw error;
  }

  const mapped = getGeoNatechNetwork(network);
  if (!mapped) throw new Error("Unsupported network.");

  const response = await fetch(`${config.baseUrl}/data/`, {
    method: "POST",
    headers: {
      Authorization: `Token ${config.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      network: mapped.geodnatechId,
      mobile_number: phone,
      plan: String(planId),
      Ported_number: true
    }),
    signal: AbortSignal.timeout(30000)
  });

  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch (_) { data = null; }

  return { httpOk: response.ok, status: response.status, data, raw };
}


async function purchaseAirtime({ network, phone, amount }) {
  const config = getGeoNatechConfig();
  if (!config.configured) {
    const error = new Error("GeoNatech API key is not configured on the backend.");
    error.code = "PROVIDER_NOT_CONFIGURED";
    throw error;
  }
  const mapped = getGeoNatechNetwork(network);
  if (!mapped) throw new Error("Unsupported network.");
  const response = await fetch(`${config.baseUrl}/topup/`, {
    method: "POST",
    headers: {
      Authorization: `Token ${config.apiKey}`,
      "Content-Type": "application/json",
      Accept: "application/json"
    },
    body: JSON.stringify({
      network: mapped.geodnatechId,
      amount: Number(amount),
      mobile_number: phone,
      Ported_number: true,
      airtime_type: "VTU"
    }),
    signal: AbortSignal.timeout(30000)
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch (_) { data = null; }
  return { httpOk: response.ok, status: response.status, data, raw };
}

module.exports = {
  GEO_BASE_URL,
  NETWORKS,
  getGeoNatechConfig,
  getGeoNatechNetwork,
  purchaseData,
  purchaseAirtime
};
