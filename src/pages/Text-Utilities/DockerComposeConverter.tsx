import { TwoWayConverter, type Format } from '../../components/TwoWayConverter';
import { composeToRun, detectDocker, runToCompose } from '../../utils/dockerCompose';

const FORMATS: [Format, Format] = [
  { label: 'docker run', ext: 'sh', mime: 'text/x-shellscript' },
  { label: 'Compose', ext: 'yaml', mime: 'application/x-yaml' },
];

const convert = (input: string, from: 0 | 1) => {
  if (from === 0) {
    const { yaml, notes } = runToCompose(input);
    return { out: yaml, note: notes.join(' ') };
  }
  const { commands, notes } = composeToRun(input);
  return { out: commands, note: notes.join(' ') };
};

const PLACEHOLDER = `docker run -d --name db \\
  -e POSTGRES_PASSWORD=example \\
  -p 5432:5432 \\
  -v pgdata:/var/lib/postgresql/data \\
  postgres:16`;

export default function DockerComposeConverter() {
  return (
    <TwoWayConverter
      id="docker_compose"
      formats={FORMATS}
      accept=".yaml,.yml,.sh,.txt"
      detect={detectDocker}
      convert={convert}
      placeholder={PLACEHOLDER}
      hint="Paste one or more docker run commands, or a Compose file. Direction is detected automatically."
      wrapOutput={false}
    />
  );
}
