// Overview.jsx
import BatteryCard from './BatteryCard';
import DriveCard from './DriveCard';
import FaultsCard from './FaultsCard';
import LocationCard from './LocationCard';
import TodayCard from './TodayCard';

export default function Overview({ vehicleId, packet, samples }) {
  return (
    <div className="overview">
      <BatteryCard battery={packet?.battery} />
      <DriveCard packet={packet} samples={samples} />
      <FaultsCard vehicleId={vehicleId} />
      <LocationCard vehicleId={vehicleId} packet={packet} className="span-2" />
      <TodayCard vehicleId={vehicleId} />
    </div>
  );
}
