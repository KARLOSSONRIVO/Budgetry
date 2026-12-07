import * as Location from 'expo-location';

export const unavailablePlace = 'Location unavailable';
export type ExpensePlace = { merchant: string; message?: string };

export async function detectExpensePlace(): Promise<ExpensePlace> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) return { merchant: unavailablePlace,
      message: 'Allow location in your phone settings to detect the place. You can still save this expense.' };
    if (!await Location.hasServicesEnabledAsync()) return { merchant: unavailablePlace,
      message: 'Turn on location services and retry, or save without a place.' };

    const lookup = async () => {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const [address] = await Location.reverseGeocodeAsync(position.coords);
      if (!address) throw new Error('No address found');
      const street = [address.streetNumber, address.street].filter(Boolean).join(' ');
      const parts = [address.name, street, address.district, address.city, address.region, address.country]
        .map(part => part?.trim()).filter((part): part is string => Boolean(part));
      const merchant = [...new Set(parts)].join(', ').slice(0, 100).trim();
      if (!merchant) throw new Error('No place found');
      return { merchant };
    };
    return await Promise.race([
      lookup(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Location timed out')), 12000);
      }),
    ]);
  } catch {
    return { merchant: unavailablePlace,
      message: 'Could not detect your place. Retry when location is available, or save without a place.' };
  } finally {
    clearTimeout(timer);
  }
}
