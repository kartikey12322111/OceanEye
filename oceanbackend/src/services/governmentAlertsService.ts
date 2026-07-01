import axios from 'axios';
import { withRetry, StaleCache } from '../utils/retry';
import GovernmentAlert from '../models/GovernmentAlert';

const REQUEST_TIMEOUT_MS = 10000;

// Cache last-known-good alert sets for 15 minutes for stale fallback.
const noaaCache = new StaleCache<ProcessedAlert[]>(15 * 60 * 1000);
const usgsCache = new StaleCache<ProcessedAlert[]>(15 * 60 * 1000);

interface NOAAAlert {
  id: string;
  type: string;
  properties: {
    event: string;
    severity: string;
    certainty: string;
    urgency: string;
    headline: string;
    description: string;
    instruction?: string;
    areaDesc: string;
    onset: string;
    expires: string;
  };
}

interface USGSEarthquake {
  id: string;
  properties: {
    mag: number;
    place: string;
    time: number;
    updated: number;
    url: string;
    detail: string;
    tsunami: number;
    title: string;
  };
  geometry: {
    coordinates: [number, number, number]; // [lng, lat, depth]
  };
}

interface ProcessedAlert {
  id: string;
  type: 'weather' | 'tsunami' | 'earthquake';
  source: 'NOAA' | 'USGS';
  title: string;
  severity: string;
  description: string;
  location: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  timestamp: string;
  expiresAt?: string;
  url?: string;
  instruction?: string;
}

export const getNOAAAlerts = async (): Promise<ProcessedAlert[]> => {
  try {
    const response = await withRetry(
      () =>
        axios.get<{ features: NOAAAlert[] }>(
          'https://api.weather.gov/alerts/active?message_type=alert',
          {
            headers: {
              'User-Agent': 'OceanGuard-App/1.0 (contact@oceanguard.com)'
            },
            timeout: REQUEST_TIMEOUT_MS,
          }
        ),
      { label: 'NOAA alerts', retries: 3 }
    );

    if (!response.data || !response.data.features) {
      return [];
    }
    const marineKeywords = ['marine', 'coastal', 'ocean', 'tsunami', 'beach', 'surf', 'rip current', 'storm surge', 'hurricane', 'tropical'];

    const alerts = response.data.features
      .filter(alert => {
        const event = alert.properties.event.toLowerCase();
        const desc = alert.properties.description.toLowerCase();
        const area = alert.properties.areaDesc.toLowerCase();

        return marineKeywords.some(keyword =>
          event.includes(keyword) || desc.includes(keyword) || area.includes(keyword)
        );
      })
      .map(alert => ({
        id: alert.id,
        type: alert.properties.event.toLowerCase().includes('tsunami') ? 'tsunami' as const : 'weather' as const,
        source: 'NOAA' as const,
        title: alert.properties.event,
        severity: alert.properties.severity || 'Unknown',
        description: alert.properties.headline || alert.properties.description,
        location: alert.properties.areaDesc,
        timestamp: alert.properties.onset || new Date().toISOString(),
        expiresAt: alert.properties.expires,
        instruction: alert.properties.instruction,
      }))
      .slice(0, 20); // Limit to 20 most recent

    noaaCache.set('noaa', alerts);
    return alerts;
  } catch (error: any) {
    console.error('Error fetching NOAA alerts:', error.message);
    // Fallback to the last successful fetch so the UI keeps showing alerts.
    const stale = noaaCache.getStale('noaa');
    if (stale) {
      console.warn('Serving stale NOAA alerts as fallback');
      return stale;
    }
    return [];
  }
};

export const getUSGSEarthquakes = async (): Promise<ProcessedAlert[]> => {
  try {
    const response = await withRetry(
      () =>
        axios.get<{ features: USGSEarthquake[] }>(
          'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&minmagnitude=4.5&limit=50&orderby=time',
          {
            headers: {
              'User-Agent': 'OceanGuard-App/1.0'
            },
            timeout: REQUEST_TIMEOUT_MS,
          }
        ),
      { label: 'USGS earthquakes', retries: 3 }
    );

    if (!response.data || !response.data.features) {
      return [];
    }

    const earthquakes = response.data.features
      .filter(eq => {
        const depth = eq.geometry.coordinates[2];
        const mag = eq.properties.mag;
        return (depth < 70 && mag >= 5.0) || eq.properties.tsunami === 1;
      })
      .map(eq => ({
        id: eq.id,
        type: 'earthquake' as const,
        source: 'USGS' as const,
        title: eq.properties.title,
        severity: eq.properties.mag >= 7.0 ? 'Extreme' : eq.properties.mag >= 6.0 ? 'Severe' : 'Moderate',
        description: `Magnitude ${eq.properties.mag.toFixed(1)} earthquake${eq.properties.tsunami ? ' - TSUNAMI POSSIBLE' : ''}`,
        location: eq.properties.place,
        coordinates: {
          lat: eq.geometry.coordinates[1],
          lng: eq.geometry.coordinates[0]
        },
        timestamp: new Date(eq.properties.time).toISOString(),
        url: eq.properties.url,
      }))
      .slice(0, 15); // Limit to 15 most recent

    usgsCache.set('usgs', earthquakes);
    return earthquakes;
  } catch (error: any) {
    console.error('Error fetching USGS earthquakes:', error.message);
    const stale = usgsCache.getStale('usgs');
    if (stale) {
      console.warn('Serving stale USGS earthquakes as fallback');
      return stale;
    }
    return [];
  }
};

export const getAllGovernmentAlerts = async (): Promise<{
  alerts: ProcessedAlert[];
  summary: {
    total: number;
    weather: number;
    tsunami: number;
    earthquake: number;
  };
}> => {
  try {
    const [noaaAlerts, usgsEarthquakes, customAlertsDocs] = await Promise.all([
      getNOAAAlerts(),
      getUSGSEarthquakes(),
      GovernmentAlert.find({
        $or: [
          { expiresAt: { $gt: new Date() } },
          { expiresAt: null },
          { expiresAt: { $exists: false } }
        ]
      })
    ]);

    const customAlerts = customAlertsDocs.map((doc: any) => ({
      id: doc._id.toString(),
      type: doc.type,
      source: doc.source,
      title: doc.title,
      severity: doc.severity,
      description: doc.description,
      location: doc.location,
      coordinates: doc.coordinates,
      timestamp: doc.createdAt.toISOString(),
      expiresAt: doc.expiresAt?.toISOString(),
      instruction: doc.instruction,
    }));

    const allAlerts = [...noaaAlerts, ...usgsEarthquakes, ...customAlerts]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    const summary = {
      total: allAlerts.length,
      weather: allAlerts.filter(a => a.type === 'weather').length,
      tsunami: allAlerts.filter(a => a.type === 'tsunami').length,
      earthquake: allAlerts.filter(a => a.type === 'earthquake').length,
    };

    return {
      alerts: allAlerts,
      summary
    };
  } catch (error: any) {
    console.error('Error fetching government alerts:', error.message);
    return {
      alerts: [],
      summary: { total: 0, weather: 0, tsunami: 0, earthquake: 0 }
    };
  }
};
