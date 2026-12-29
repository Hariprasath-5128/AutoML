import logoUrl from '../../../../../static/img/app_logo/logo.svg';

/** Render the minimal AutoML placeholder logo mark during loading states. */
export function LoadingLogo() {
  return (
    <img
      src={logoUrl}
      alt=""
      width={64}
      height={64}
      className="h-16 w-16 rounded-xl object-contain"
      aria-hidden="true"
    />
  );
}
