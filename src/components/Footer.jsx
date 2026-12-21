import intuteLogo from '../assets/Intute.png';

export default function Footer() {
  return (
    <footer className="app-footer">
      <span>Secured by</span>
      <a href="https://www.intute.in/" target="_blank" rel="noopener noreferrer">
        <img src={intuteLogo} alt="" />Intute.ai
      </a>
    </footer>
  );
}
