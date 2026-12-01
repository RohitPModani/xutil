interface MacAddress {
  forms: [string, string][];
  multicast: boolean;
  locallyAdministered: boolean;
}

/** Format a 48-bit MAC address without looking up a vendor or making a request. */
export function formatMacAddress(input: string): MacAddress {
  const address = input.trim();
  if (!/^(?:[\da-f]{12}|(?:[\da-f]{2}:){5}[\da-f]{2}|(?:[\da-f]{2}-){5}[\da-f]{2}|(?:[\da-f]{4}\.){2}[\da-f]{4})$/i.test(address)) {
    throw new Error('Enter 12 hexadecimal digits as colon, hyphen, Cisco dotted or bare notation.');
  }
  const bare = address.toLowerCase().replace(/[:.-]/g, '');
  const octets = bare.match(/.{2}/g)!;
  const first = Number.parseInt(octets[0], 16);
  return {
    forms: [octets.join(':'), octets.join('-'), bare.match(/.{4}/g)!.join('.'), bare]
      .map(value => [value, value.toUpperCase()]),
    multicast: (first & 1) !== 0,
    locallyAdministered: (first & 2) !== 0,
  };
}
