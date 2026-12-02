/**
 * Tools that are used together across categories: a JWT decoder and its
 * encoder, Merge PDF and Images to PDF. Every tool in a group links to the
 * others that sit in a different category; tools in the same category are
 * already linked under "More in". Read by ToolPage and scripts/prerender.mjs.
 */
export const relatedGroups: string[][] = [
  ['jwt', 'jwt_encoder', 'base', 'hash'],
  ['pdf_merge', 'pdf_split', 'images_pdf', 'image_compressor', 'image_converter'],
  ['exif', 'image_resizer', 'image_compressor', 'image_converter'],
  ['svg_optimizer', 'svg_jsx', 'svg_png', 'favicon'],
  ['html_jsx', 'html_formatter', 'html_to_markdown', 'html'],
  ['curl_converter', 'http_headers', 'http_status_codes', 'eurl', 'url_parser', 'string_escape'],
  ['cert_decoder', 'key_pair', 'hash', 'base'],
  ['totp', 'password', 'qr_code', 'base'],
  ['saml_decoder', 'xml_formatter', 'cert_decoder'],
  ['bcrypt', 'password', 'hash', 'aes'],
  ['unix_utc', 'epoch', 'cron_parser', 'date_difference', 'timezone'],
  ['json_validator', 'json_schema_validator', 'json_schema_generator', 'json_ts', 'json_zod', 'string_escape'],
  ['csv_json', 'json_to_csv', 'markdown_table', 'sort_lines', 'duplicate_line_remover'],
  ['text_base', 'base_number', 'ascii_table', 'bit_byte'],
  ['color_picker', 'contrast_checker', 'color_palette', 'gradient_generator'],
  ['meta_tags', 'robots_txt', 'redirect_generator', 'utm_builder', 'slug', 'url_parser', 'http_status_codes'],
  ['regex', 'regex_cheatsheet', 'find_replace', 'extract_text', 'string_escape'],
  ['invisible_chars', 'string_counter', 'text_compare', 'emoji'],
  ['px_rem', 'aspect_ratio', 'image_resizer', 'box_shadow_generator'],
  ['download_time', 'bit_byte'],
  ['mime_types', 'http_headers', 'base64_image', 'base64_to_image'],
  ['emoji', 'ascii_table', 'text_base'],
  ['country_codes', 'currency_codes', 'timezone'],
  ['extract_text', 'eurl', 'url_parser'],
  ['env_json', 'string_escape', 'toml_json'],
  ['yaml_formatter', 'yaml_json', 'json_to_yaml', 'json_validator'],
  ['xml_json', 'json_to_xml', 'xml_formatter'],
  ['base64_to_image', 'base64_image', 'image_converter', 'image_compressor'],
  ['docker_compose', 'yaml_json', 'json_to_yaml', 'env_json', 'curl_converter'],
  ['ipv6_calc', 'cidr', 'wireguard'],
  ['wireguard', 'key_pair', 'qr_code', 'password'],
  ['dns_records', 'meta_tags', 'robots_txt'],
  ['raid_calc', 'bit_byte', 'download_time'],
  ['htpasswd', 'bcrypt', 'argon2', 'password', 'redirect_generator'],
  ['argon2', 'bcrypt', 'hash', 'password'],
  ['mermaid', 'markdown', 'svg_png', 'svg_optimizer'],
  ['ascii_art', 'text_case', 'lorem', 'string_escape'],
  ['date_calc', 'date_difference', 'timezone', 'unix_utc'],
];

/** Ids related to `id` outside its own category, nearest groups first, at most six. */
export function crossRelated(id: string, categoryOf: (id: string) => string | undefined): string[] {
  const own = categoryOf(id);
  const out: string[] = [];
  for (const group of relatedGroups) {
    if (!group.includes(id)) continue;
    for (const other of group) if (other !== id && categoryOf(other) !== own && !out.includes(other)) out.push(other);
  }
  return out.slice(0, 6);
}
