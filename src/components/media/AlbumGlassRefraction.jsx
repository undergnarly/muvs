import { Fragment } from 'react';
import { ALBUM_GLASS_PRESET, GLASS_CHANNEL_SCALES } from '../../utils/albumGlassOptics';

const channels = [
    ['red', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['green', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['blue', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
];

export function AlbumGlassRefraction({ map }) {
    return (
        <svg className="ap-optics-defs" width="0" height="0" aria-hidden="true" focusable="false">
            <defs>
                <filter id={map.id} x="0" y="0" width={map.width} height={map.height}
                    filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
                    <feImage href={map.href} x="0" y="0" width={map.width} height={map.height}
                        preserveAspectRatio="none" result="bevel" />
                    <feGaussianBlur in="SourceGraphic" stdDeviation={ALBUM_GLASS_PRESET.blurAmount * 18} result="softBackdrop" />
                    {channels.map(([name, matrix], index) => (
                        <Fragment key={name}>
                            <feDisplacementMap in="softBackdrop" in2="bevel" scale={GLASS_CHANNEL_SCALES[index]}
                                xChannelSelector="R" yChannelSelector="G" result={`${name}Bent`} />
                            <feColorMatrix in={`${name}Bent`} type="matrix" values={matrix} result={name} />
                        </Fragment>
                    ))}
                    <feComposite in="red" in2="green" operator="arithmetic" k2="1" k3="1" result="redGreen" />
                    <feComposite in="redGreen" in2="blue" operator="arithmetic" k2="1" k3="1" />
                </filter>
            </defs>
        </svg>
    );
}
