import type { SEODescriptionContent } from './types';

export const requested2Seo: Record<string, SEODescriptionContent> = {
  dockerCompose: {
    title: 'Docker Run to Compose Converter',
    seo: 'Docker Run to Docker Compose Converter and Back | XUtil',
    body: `Convert docker run commands into a compose.yaml file, or turn each service in a Compose file back into a docker run command, in your browser.

## How to use

1. Paste one or more \`docker run\` commands, or a Compose file. The direction is detected from the text; use the switch above the input to set it by hand.
2. Read the note under the output. It names every option that was not converted and anything that has no equivalent on the other side.
3. Copy the result or download it. You can also load a \`.sh\` or \`.yaml\` file.

## What it does

- Splits each command the way bash would: single and double quotes, \`$'…'\` strings and backslash line continuations. A leading \`$\` prompt and \`sudo\` are skipped, and \`&&\` or \`;\` separate commands. Each \`docker run\` becomes one service, named after \`--name\` or the image.
- Converts \`--name\`, \`-p\` (including \`127.0.0.1:8080:80/tcp\` and port ranges), \`-v\` and \`--mount\` (bind, named volume and tmpfs), \`-e\`, \`--env-file\`, \`--restart\`, \`--network\`, \`--hostname\`, \`-w\`, \`-u\`, \`--entrypoint\`, \`--cap-add\`, \`--cap-drop\`, \`--device\`, \`--privileged\`, \`--label\`, \`--log-driver\`, \`--log-opt\`, the \`--health-*\` options, \`--add-host\`, \`--dns\`, \`--shm-size\`, \`--ulimit\`, \`--tmpfs\`, \`--init\`, \`-i\` and \`-t\`, plus the image, the command and its arguments.
- \`--gpus\` becomes a device reservation under \`deploy.resources.reservations.devices\` with the \`nvidia\` driver; \`-m\` and \`--cpus\` become \`deploy.resources.limits\`.
- Named volumes are also declared under a top-level \`volumes:\` key. A network other than \`host\`, \`none\` or \`bridge\` is declared \`external: true\`, because docker run expects it to exist already; \`--network host\` becomes \`network_mode: host\`.
- A \`$VAR\` that the shell would have expanded stays a variable, which Compose fills in from the environment or a \`.env\` file. A literal \`$\`, such as one inside single quotes, is written \`$$\`. \`$(pwd)\` or \`$PWD\` at the start of a volume path becomes \`.\`, since Compose reads relative paths from the file's folder.
- The output follows the Compose Specification used by \`docker compose\`, so it has no \`version:\` key. Ports are always quoted.
- Going the other way, each service becomes one \`docker run -d\` command, named after \`container_name\` or the service. Relative bind paths become \`$PWD/…\`, and values holding \`\${VAR}\` are put in double quotes so the shell fills them in as Compose would.
- It does not convert options with no Compose key, such as \`-P\`, \`--stop-timeout\` or \`--network-alias\`; they are listed instead. \`-d\` and \`--rm\` have no Compose key either: \`docker compose up -d\` and \`docker compose down\` do those jobs. From Compose it does not convert \`build\`, \`depends_on\`, \`profiles\`, \`secrets\` or \`deploy.replicas\`; the note says what to do for each, such as running \`docker build\` first or starting dependencies in order. It does not read \`.env\` files or check options against your Docker version.

## Example

\`\`\`
docker run -d --name db -e POSTGRES_PASSWORD=example -p 5432:5432 -v pgdata:/var/lib/postgresql/data postgres:16
→
services:
  db:
    image: postgres:16
    container_name: db
    environment:
      POSTGRES_PASSWORD: example
    ports:
      - "5432:5432"
    volumes:
      - pgdata:/var/lib/postgresql/data
volumes:
  pgdata:
\`\`\`

## Privacy

Commands and Compose files are converted in the browser. Nothing is uploaded and nothing is run, so passwords passed with \`-e\` stay on this page.`,
    faq: [
      {
        q: 'How do I convert a docker run command to docker compose?',
        a: 'Each docker run becomes one service under services:. The image goes in image:, -p in ports:, -v in volumes:, -e in environment: and --restart in restart:. Named volumes also need a top-level volumes: entry. Paste the command above and the file is written for you.',
      },
      {
        q: 'How do I turn a docker-compose.yml back into docker run commands?',
        a: 'Write one docker run per service, turning ports into -p, volumes into -v, environment into -e and the service command into arguments after the image. depends_on and build have no docker run equivalent, so start dependencies first and build images with docker build.',
      },
      {
        q: 'Do I still need the version key in docker-compose.yml?',
        a: 'No. Docker Compose v2 follows the Compose Specification, which ignores the top-level version: key, and recent releases warn that it is obsolete. A file that starts with services: is enough.',
      },
      {
        q: 'How do I use --gpus all in docker compose?',
        a: 'Add a device reservation to the service: deploy.resources.reservations.devices with driver: nvidia, count: all and capabilities: [gpu]. Use device_ids instead of count to pick specific GPUs.',
      },
    ],
  },

  htpasswdGenerator: {
    title: 'Htpasswd Generator',
    seo: 'Htpasswd Generator: bcrypt, MD5 and SHA-1 | XUtil',
    body: `An htpasswd generator that writes .htpasswd lines with bcrypt, Apache MD5 or SHA-1 for one or many users, and checks a password against a line.

## How to use

1. Choose a format. bcrypt is the default; for bcrypt, set the cost factor (4 to 16, default 10).
2. Type a user name and password. **Add user** adds a row; pasting \`user:password\` lines into a user name field adds one row per line.
3. The file updates as you type. Copy it or download it as \`.htpasswd\`; **New salts** hashes every line again with fresh salts.
4. To check a line, switch to **Verify**, paste \`user:hash\` (or the hash alone) and type the password.

## What it does

- **bcrypt** lines start with \`$2y$\`, the prefix Apache's \`htpasswd -B\` writes. Apache's own default cost is 5; this page uses 10. bcrypt reads only the first 72 bytes of a password, and the page warns when one is longer.
- **Apache MD5** lines start with \`$apr1$\`, then an 8-character random salt and 1,000 rounds of MD5. The implementation is checked against lines written by Apache's \`htpasswd\`.
- **SHA-1** lines are \`{SHA}\` followed by the Base64 of an unsalted SHA-1 digest.
- Apache MD5 and SHA-1 are weak: both are fast to guess, and SHA-1 has no salt, so two users with the same password get the same line. Use bcrypt wherever the server reads it.

| Format | Apache | Nginx |
| --- | --- | --- |
| bcrypt | Yes (2.4) | Only where the system \`crypt()\` supports bcrypt |
| Apache MD5 | Yes, \`htpasswd\` default | Yes |
| SHA-1 | Yes | Yes |

- Verify reads bcrypt (\`$2a$\`, \`$2b$\`, \`$2y$\`), \`$apr1$\` and \`{SHA}\`. It does not read DES crypt, \`$1$\`, \`$5$\`, \`$6$\`, \`{SSHA}\` or plain-text lines.
- It does not edit a file on a server. To add a user to an existing file, append the new line to it.

## Example

\`\`\`
user      alice
password  password
→ alice:$apr1$5KOdoUom$GMZXe2NMYXrFgii4knQjO0    (Apache MD5, salt 5KOdoUom)
→ alice:{SHA}W6ph5Mm5Pz8GgiULbPgzG37mj9g=          (SHA-1)
\`\`\`

## Privacy

Passwords are hashed in JavaScript on this page. Nothing is uploaded and nothing is stored.`,
    faq: [
      {
        q: 'How do I create an .htpasswd file without the htpasswd command?',
        a: 'Enter each user name and password here, pick bcrypt, and download the result as .htpasswd. Each line is user:hash, so the file is the same as one written by htpasswd -B.',
      },
      {
        q: 'Which password format does Nginx accept in .htpasswd?',
        a: 'Nginx has its own code for Apache MD5 ($apr1$) and {SHA} lines, so those always work. Other hashes, bcrypt included, go to the system crypt() function, so they work only where that function supports them.',
      },
      {
        q: 'Is htpasswd MD5 secure?',
        a: 'Not by current standards. Apache MD5 is 1,000 rounds of MD5, which a GPU can guess at high speed. Use bcrypt where the server supports it, and keep the file out of the web root.',
      },
      {
        q: 'How do I add another user to an existing .htpasswd file?',
        a: 'Generate a line for the new user and append it to the file, one user per line. If the user already exists, replace that line instead of adding a second one.',
      },
    ],
  },

  argon2Generator: {
    title: 'Argon2 Hash Generator',
    seo: 'Argon2 Hash Generator and Verifier (Argon2id) | XUtil',
    body: `An Argon2 hash generator that hashes a password with Argon2id, Argon2i or Argon2d, shows the PHC string and raw hash, and checks a password against a hash.

## How to use

1. In **Hash** mode, type a password. The hash appears shortly after you stop typing.
2. Pick the variant and set memory (KiB), iterations, parallelism and hash length. **Reset to OWASP defaults** puts back the starting values.
3. The salt is 16 random bytes by default; press **New salt** for another. To reproduce a hash, choose **Text**, **Hex** or **Base64** and enter the salt.
4. Copy the PHC string, which is what you store, or the raw hash in hex.
5. To check a password, switch to **Verify**, paste a PHC string and type the password. The parameters read from the string are listed under the result.

## What it does

- Hashing uses the hash-wasm library, compiled to WebAssembly, in a background worker, so the page stays responsive while a large memory setting takes seconds.
- The defaults are the first Argon2id setting in the [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#argon2id): 19 MiB of memory (19,456 KiB), 2 iterations and a parallelism of 1. [RFC 9106](https://www.rfc-editor.org/rfc/rfc9106#section-4) recommends 2 GiB, 1 iteration and 4 lanes, or 64 MiB, 3 iterations and 4 lanes where memory is short.
- Memory is capped at 1 GiB (1,048,576 KiB) so the tab does not run out of memory, which rules out the RFC's 2 GiB option here. Lanes are computed one after another, not in parallel.
- The salt must be at least 8 bytes. The output is a PHC string, \`$argon2id$v=19$m=…,t=…,p=…$salt$hash\`, with the salt and hash in Base64 without padding; \`v=19\` is Argon2 version 1.3.
- Results are checked against the test vectors of the Argon2 reference implementation.
- Verify recomputes the hash with the parameters and salt from the string and compares the result. It does not read the older version 16 strings or memory settings above the cap, and it does not support a secret key (pepper) or associated data.

## Example

\`\`\`
password     password
salt (text)  somesalt
Argon2id, m=65536, t=2, p=1, 32 bytes
→ $argon2id$v=19$m=65536,t=2,p=1$c29tZXNhbHQ$CTFhFdXPJO1aFaMaO6Mm5c8y7cJHAph8ArZWb2GRPPc
  hex 09316115d5cf24ed5a15a31a3ba326e5cf32edc24702987c02b6566f61913cf7
\`\`\`

## Privacy

The password is hashed in a worker on this page. Nothing is uploaded and nothing is stored.`,
    faq: [
      {
        q: 'What are the recommended Argon2id parameters?',
        a: 'OWASP suggests at least 19 MiB of memory, 2 iterations and a parallelism of 1, or more memory with fewer iterations. RFC 9106 recommends 2 GiB, 1 iteration and 4 lanes, or 64 MiB, 3 iterations and 4 lanes when memory is limited. Use a 16-byte random salt and a 32-byte hash.',
      },
      {
        q: 'What is the difference between Argon2id, Argon2i and Argon2d?',
        a: 'Argon2d reads memory in an order that depends on the password, which resists GPU cracking but can leak through side channels. Argon2i uses a fixed order. Argon2id starts like Argon2i and continues like Argon2d, and it is the variant recommended for passwords.',
      },
      {
        q: 'What does an Argon2 hash string like $argon2id$v=19$m=65536,t=2,p=1 mean?',
        a: 'It is a PHC string: the variant, the version (19 is Argon2 1.3), the memory in KiB, the number of iterations and the parallelism, followed by the salt and the hash in Base64. Everything needed to verify a password is in the string.',
      },
      {
        q: 'Is Argon2 better than bcrypt?',
        a: 'For new systems, yes. Argon2id needs a configurable amount of memory, which makes GPU and ASIC attacks expensive, while bcrypt uses a fixed 4 KiB. OWASP lists Argon2id first and keeps bcrypt for legacy systems.',
      },
    ],
  },
};
