import { Img, Section, Text } from '@react-email/components';

const olive = '#51602E';
const serif = "'Playfair Display', Georgia, 'Times New Roman', serif";

/**
 * The same mark the site header shows: public/logo.png, in its original black, on
 * the email's own paper background. No tile behind it — the artwork stands alone.
 *
 * baseUrl always points at a public origin (see emailAssetOrigin), never localhost,
 * because an image an inbox cannot reach is a broken image. Drawn at 44px from a
 * 32px source, which is the only artwork that exists for the mark; much larger and
 * it goes soft.
 */
export function BrandMark({ baseUrl }: { baseUrl: string }) {
  return (
    <Section style={{ textAlign: 'center' }}>
      <Img
        src={`${baseUrl}/logo.png`}
        width="44"
        height="44"
        alt="Anonify"
        style={{ display: 'block', margin: '0 auto', border: 0 }}
      />
      <Text
        style={{
          margin: '10px 0 24px',
          fontFamily: serif,
          fontSize: '20px',
          fontWeight: 700,
          letterSpacing: '3px',
          color: olive,
        }}
      >
        ANONIFY
      </Text>
    </Section>
  );
}
