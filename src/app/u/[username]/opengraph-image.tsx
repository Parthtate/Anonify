import { ImageResponse } from 'next/og';

/**
 * The preview card for an inbox link, which is the first thing anyone sees when the
 * link is pasted into WhatsApp or Instagram. It names the recipient, because a card
 * reading "Write to @someone" earns a tap and a generic product card does not.
 *
 * Rendered per request rather than shipped as a PNG so it follows the username. No
 * webfont is fetched: ImageResponse would have to load it over the network, and a
 * card that sometimes fails to render is worse than one in the default sans.
 */
export const runtime = 'edge';
export const alt = 'Write an anonymous note on Anonify';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const OLIVE = '#51602E';
const PAPER = '#EEF1E4';
const SAGE = '#B3C186';
const CLAY = '#BC6C25';

export default function Image({ params }: { params: { username: string } }) {
  const username = decodeURIComponent(params.username).slice(0, 20);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: OLIVE,
          padding: '72px 80px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div
            style={{
              width: '14px',
              height: '14px',
              borderRadius: '50%',
              background: CLAY,
              display: 'flex',
            }}
          />
          <div
            style={{
              fontSize: '30px',
              letterSpacing: '6px',
              color: PAPER,
              fontWeight: 700,
              display: 'flex',
            }}
          >
            ANONIFY
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: '34px', color: SAGE, display: 'flex' }}>
            Write an anonymous note to
          </div>
          <div
            style={{
              fontSize: '96px',
              lineHeight: 1.05,
              fontWeight: 700,
              color: PAPER,
              display: 'flex',
              marginTop: '12px',
            }}
          >
            @{username}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              background: PAPER,
              color: OLIVE,
              fontSize: '26px',
              fontWeight: 700,
              padding: '14px 26px',
              borderRadius: '999px',
              display: 'flex',
            }}
          >
            No sign-in needed
          </div>
          <div style={{ fontSize: '26px', color: SAGE, display: 'flex' }}>
            Abuse is filtered before delivery
          </div>
        </div>
      </div>
    ),
    size
  );
}
