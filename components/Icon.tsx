const PATHS = {
  check: 'M5 12.5l4.500 4.500L19 7.500',
  alert: 'M12 7v6M12 16.500v.5M12 3a9 9 0 100 18 9 9 0 000-18z',
  close: 'M6 6l12 12M18 6L6 18',
  home: 'M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z',
  gift: 'M4 9h16v4H4zM6 13h12v7H6zM12 9v11M12 9C8 9 6.500 7.500 7.500 5.500S11.500 5 12 9c.5-4 3.500-5.500 4.500-3.500S16 9 12 9z',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5',
  scroll: 'M7 4h11v13a3 3 0 01-3 3H6a2 2 0 01-2-2v-1h9v1a2 2 0 002 2M7 4v13M10.500 8.500h4.500M10.500 12.500h4.500',
  people: 'M9 11a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM2.500 20c0-3.500 3-6 6.500-6s6.500 2.500 6.500 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2.200.8 3.500 2.800 3.500 5.500',
  truck: 'M3 6h11v11H3zM14 10h4l3 3.500V17h-7zM7 19.500a2 2 0 100-4 2 2 0 000 4zM17.500 19.500a2 2 0 100-4 2 2 0 000 4z',
  gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5zM9 19.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  plus: 'M12 5v14M5 12h14',
  edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  link: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4 4',
  photo: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 9.500h.01',
  exit: 'M14 4H5v16h9M10 12h10M17 9l3 3-3 3',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
