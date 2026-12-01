import type { SEODescriptionContent } from './types';

export const requested1Seo: Record<string, SEODescriptionContent> = {
  ipv6Calc: {
    title: 'IPv6 Subnet Calculator',
    seo: 'IPv6 Subnet Calculator: Prefix, Range, ip6.arpa | XUtil',
    body: `An IPv6 subnet calculator that shows the network, address range, address count, reverse DNS name and address type of a prefix, and splits it into subnets.

## How to use

1. Type an IPv6 address with a prefix length, for example \`2001:db8:abcd:12::1/56\`. A bare address is read as /128.
2. Read the results on the right. Each row has its own copy button, and the panel copies them all at once.
3. Under Subnets, enter a longer prefix such as 64 to list the subnets inside the network, then copy or download the list.

## What it does

- Accepts the full form, the \`::\` short form and addresses with an IPv4 tail such as \`::ffff:192.0.2.1\`. Upper and lower case both work.
- Shows the address in its RFC 5952 form (lower case, no leading zeros, the longest run of zero groups as \`::\`) and in its full eight-group form.
- Gives the network, first and last address, and the number of addresses, exactly and as a power of two. IPv6 has no broadcast address, so the whole range is listed.
- Names the address type: global unicast, unique local, link-local, multicast with its scope, loopback, documentation (2001:db8::/32 and 3fff::/20), IPv4-mapped, 6to4, Teredo and other special ranges. Where an IPv4 address is embedded, it is shown.
- Writes the PTR name under ip6.arpa and the reverse zones that cover the prefix. A prefix that is not a multiple of 4 needs more than one zone, and all of them are listed.
- Splits the network into subnets of a longer prefix, lists the first 256 and says how many there are in total.
- Does not accept zone ids such as \`%eth0\`, which only mean something on one machine. It does not look anything up in DNS or check who holds an address.

## Example

\`\`\`
Input:          2001:db8:abcd:12::1/56
Network:        2001:db8:abcd::/56
Last address:   2001:db8:abcd:ff:ffff:ffff:ffff:ffff
Addresses:      4,722,366,482,869,645,213,696 (2^72)
Address type:   Documentation (RFC 3849)
Reverse zone:   0.0.d.c.b.a.8.b.d.0.1.0.0.2.ip6.arpa
Subnets of /64: 256, from 2001:db8:abcd::/64 to 2001:db8:abcd:ff::/64
\`\`\`

## Privacy

Everything is worked out in the browser from what you type. No request is made and nothing is stored.`,
    faq: [
      {
        q: 'How many /64 subnets are in a /48?',
        a: '65,536, which is 2 to the power of 16. A /56 holds 256 /64 subnets and a /60 holds 16. Enter the larger prefix and 64 as the subnet prefix to list them.',
      },
      {
        q: 'How do I write the ip6.arpa name for an IPv6 address?',
        a: 'Write the address out in full as 32 hex digits, reverse them, put a dot between each one and add ip6.arpa. Reverse zones are delegated on 4-bit boundaries, so a /48 is one zone of 12 digits.',
      },
      {
        q: 'What is the shortest correct way to write an IPv6 address?',
        a: 'RFC 5952 says to use lower case, drop leading zeros in each group, and replace the longest run of two or more zero groups with ::. On a tie the first run is shortened, and a single zero group stays as 0.',
      },
      {
        q: 'Why is fe80::1%eth0 rejected?',
        a: 'The part after % is a zone id. It names a network interface on one machine, so it has no meaning for subnet maths. Remove it and the address is read normally.',
      },
    ],
  },

  wireguardConfig: {
    title: 'WireGuard Config Generator',
    seo: 'WireGuard Config Generator with QR Codes | XUtil',
    body: `A WireGuard config generator that makes the keys, a server wg0.conf and a config with a QR code for each peer, all inside your browser.

## How to use

1. Enter the server endpoint (the host name or IP address clients connect to) and the listen port.
2. Enter the server's address inside the tunnel with the tunnel's prefix, such as \`10.0.0.1/24\`, and the number of peers. Peers get the next free addresses.
3. Choose what peers send through the tunnel: all traffic, only the tunnel network, or your own list of ranges. Add DNS servers, a keepalive and preshared keys if you want them.
4. Copy or download \`wg0.conf\` for the server and one \`.conf\` file per peer, or scan a peer's QR code in the WireGuard mobile app. New keys makes a fresh set.

## What it does

- Makes X25519 key pairs the way \`wg genkey\` and \`wg pubkey\` do: 32 random bytes from the browser's secure random generator, clamped, with the public key derived from them. Preshared keys are 32 random bytes, as from \`wg genpsk\`.
- Writes a server config with one \`[Peer]\` section per client, each allowed its own /32 address, and a client config per peer with \`Address\`, \`DNS\`, \`Endpoint\`, \`AllowedIPs\` and \`PersistentKeepalive\`.
- Puts an IPv6 endpoint in square brackets, and skips the network, broadcast and server addresses when it numbers the peers.
- Accepts the private key of a running server, so new peers can be added to it, and has a separate box that turns any private key into its public key.
- Does not add \`PostUp\` firewall rules or turn on IP forwarding. A full tunnel needs both on the server, and the exact commands depend on its firewall and network interface. The tunnel range is IPv4 only.

## Example

\`\`\`
Endpoint vpn.example.com, port 51820, tunnel 10.0.0.1/24, 1 peer

wg0.conf                         peer1.conf
[Interface]                      [Interface]
Address = 10.0.0.1/24            PrivateKey = (peer key)
ListenPort = 51820               Address = 10.0.0.2/32
PrivateKey = (server key)        DNS = 1.1.1.1

[Peer]                           [Peer]
# Peer 1                         PublicKey = (server public key)
PublicKey = (peer public key)    Endpoint = vpn.example.com:51820
AllowedIPs = 10.0.0.2/32         AllowedIPs = 0.0.0.0/0, ::/0
                                 PersistentKeepalive = 25
\`\`\`

## Privacy

Keys are generated in your browser and never sent anywhere; the page makes no request with your settings or keys and stores nothing. Reloading the page discards them, so download the files you need first.`,
    faq: [
      {
        q: 'Is it safe to generate WireGuard keys in a browser?',
        a: 'Here the keys are made by code running on your own device, using the browser’s secure random number generator, and are never uploaded. Once the page has loaded you can disconnect from the network and it still works. If your policy requires keys to be made on the server, use wg genkey there and paste the server key into the optional field.',
      },
      {
        q: 'What does AllowedIPs mean in WireGuard?',
        a: 'On a client it lists the destinations sent through the tunnel: 0.0.0.0/0, ::/0 sends everything. On the server, each peer’s AllowedIPs is the address that peer may use inside the tunnel, usually a single /32.',
      },
      {
        q: 'What is a preshared key in WireGuard?',
        a: 'An optional extra secret shared by the two ends of one peer connection. WireGuard mixes it into the handshake as an additional layer of symmetric encryption, for post-quantum resistance. Both configs for that peer must carry the same value.',
      },
      {
        q: 'What PersistentKeepalive value should I use?',
        a: 'For a peer behind NAT or a firewall, 25 seconds is the interval the WireGuard documentation suggests. Leave it blank for a peer that does not need to stay reachable while idle.',
      },
    ],
  },

  dnsRecords: {
    title: 'SPF & DMARC Record Generator',
    seo: 'SPF & DMARC Record Generator for DNS TXT | XUtil',
    body: `An SPF and DMARC record generator that builds the DNS TXT values for your mail senders and policy, and counts SPF DNS lookups against the limit of 10.

## How to use

1. Under SPF, tick the mail providers you send through, choose whether the domain's own A or MX servers send mail, and add any IP addresses or other include domains.
2. Choose what happens to mail from anywhere else: \`-all\` (fail), \`~all\` (soft fail) or \`?all\` (neutral).
3. Under DMARC, choose the policy and, if you want reports, the addresses they go to. The other tags are optional.
4. Publish each record at your DNS host as a TXT record with the name and value shown. To change a record you already have, paste it into the Read box and press Read into fields.

## What it does

- Builds \`v=spf1\` records from \`a\`, \`mx\`, \`ip4\`, \`ip6\` and \`include\` mechanisms, plus any other terms you type, ending with the \`all\` you choose. Presets add the include values that Google Workspace, Microsoft 365, Amazon SES, SendGrid, Mailgun, Fastmail and Proton Mail give in their own setup guides.
- Counts the terms that need DNS lookups (\`include\`, \`a\`, \`mx\`, \`ptr\`, \`exists\` and \`redirect\`) and warns above 10, the limit in RFC 7208. It cannot see the lookups inside each included record, so the real total may be higher.
- Shows a zone file line with the value split into quoted strings of at most 255 characters, the size limit of one TXT string, when a record is longer than that.
- Builds \`v=DMARC1\` records with \`p\`, \`sp\`, \`pct\`, \`rua\`, \`ruf\`, \`adkim\`, \`aspf\` and \`fo\`, leaving out tags that only repeat the default. Report addresses are checked and given the \`mailto:\` prefix.
- Reads an existing SPF or DMARC record back into the fields, including one split into quoted strings, and says which tags it could not keep.
- Does not query DNS, so it cannot check what is published now, and it does not make DKIM or BIMI records.

## Example

\`\`\`
SPF    name @        TXT  v=spf1 mx include:_spf.google.com ~all
DMARC  name _dmarc   TXT  v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com
\`\`\`

## Privacy

The records are built in the browser from what you enter. No DNS query or other request is made, and nothing is stored.`,
    faq: [
      {
        q: 'What is the SPF 10 DNS lookup limit?',
        a: 'RFC 7208 lets a receiver make at most 10 DNS lookups while checking one SPF record, counting include, a, mx, ptr, exists and redirect, and the lookups inside included records. Over 10, the check ends in a permanent error, so SPF cannot pass for any message.',
      },
      {
        q: 'Can a domain have two SPF records?',
        a: 'No. With more than one v=spf1 record the check returns a permanent error. Merge the mechanisms into one record with a single all at the end.',
      },
      {
        q: 'What is the difference between ~all and -all in SPF?',
        a: '-all asks receivers to treat mail from unlisted servers as a fail, and ~all as a soft fail, which usually means accepting it but marking it as suspicious.',
      },
      {
        q: 'Which DMARC policy should I start with?',
        a: 'Start with p=none and an rua address to collect aggregate reports without affecting delivery. When the reports show your own mail passing SPF or DKIM in alignment, move to p=quarantine and then p=reject.',
      },
    ],
  },

  raidCalc: {
    title: 'RAID Calculator',
    seo: 'RAID Calculator: RAID 5, 6, 10 and RAIDZ Capacity | XUtil',
    body: `A RAID calculator that works out usable capacity, space lost to redundancy and how many disks can fail for RAID 0, 1, 5, 6, 10 and ZFS RAIDZ1 to RAIDZ3.

## How to use

1. Enter the number of disks and the size of one disk.
2. Choose the unit. Drive labels use TB (powers of 1000); many operating systems report TiB (powers of 1024) and call it TB.
3. Choose a RAID level for the summary, and compare every level in the table below it.

## What it does

- Uses the standard formulas for equal disks: RAID 0 adds them all, RAID 1 keeps one disk's worth, RAID 5 and RAIDZ1 lose one disk to parity, RAID 6 and RAIDZ2 lose two, RAIDZ3 loses three, and RAID 10 keeps half.
- Shows usable space in TB and TiB, the space lost to redundancy, the share kept for data, and how many disks can fail without losing data. For RAID 10 it gives the guaranteed figure (one) and the best case (one in each mirror pair).
- Checks the minimum number of disks for each level (2 for RAID 0 and 1, 3 for RAID 5 and RAIDZ1, 4 for RAID 6, RAID 10 and RAIDZ2, 5 for RAIDZ3) and that RAID 10 has an even number.
- Does not model mixed disk sizes, hot spares, ZFS metadata, RAIDZ allocation padding or slop space, all of which reduce what you can store. With mixed sizes, enter the smallest disk.

## Example

\`\`\`
6 disks × 4 TB = 24 TB raw

RAID 0    24 TB  (21.83 TiB)  100%     0 disks can fail
RAID 5    20 TB  (18.19 TiB)  83.33%   1
RAID 6    16 TB  (14.55 TiB)  66.67%   2
RAID 10   12 TB  (10.91 TiB)  50%      1 (up to 3)
RAIDZ3    12 TB  (10.91 TiB)  50%      3
\`\`\`

## Privacy

The figures are worked out in the browser. Nothing you enter is sent or stored.`,
    faq: [
      {
        q: 'How much usable space does RAID 5 give?',
        a: 'One disk less than the number of disks: four 4 TB disks give 12 TB. RAID 6 gives two disks less, so the same four disks give 8 TB.',
      },
      {
        q: 'Why does a 4 TB drive show as 3.6 TB?',
        a: 'Drive makers count 1 TB as 1,000,000,000,000 bytes. Many operating systems divide by powers of 1024 instead, which gives about 3.64 TiB, and often label it TB.',
      },
      {
        q: 'Is RAID 6 or RAID 10 safer?',
        a: 'RAID 6 survives any two disk failures. RAID 10 is only certain to survive one, because losing both disks of one mirror pair loses the array, though it can survive more if they fall in different pairs. RAID 10 has no parity to compute, so it usually writes and rebuilds faster.',
      },
      {
        q: 'How much space does ZFS RAIDZ2 lose?',
        a: 'By the simple formula, two disks’ worth of parity: six 4 TB disks give 16 TB. A real pool shows less, because ZFS also uses space for metadata, padding and a reserve called slop space.',
      },
    ],
  },
};
