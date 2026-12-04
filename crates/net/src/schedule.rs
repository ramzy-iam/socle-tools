/// The manifest is fetched at most once a day (ARCHITECTURE §10.3).
pub const CHECK_INTERVAL_SECONDS: u64 = 24 * 60 * 60;

/// Whether to fetch the manifest now. `now` and `last_check` are seconds since the Unix epoch.
/// Never on a metered connection; a last check in the future (the clock was set back) does not
/// stop checks for good.
pub fn check_due(now: u64, last_check: Option<u64>, metered: bool) -> bool {
    if metered {
        return false;
    }
    let Some(last_check) = last_check else {
        return true;
    };
    match now.checked_sub(last_check) {
        Some(elapsed) => elapsed >= CHECK_INTERVAL_SECONDS,
        None => true,
    }
}

/// Whether Windows says the connection costs money by the byte or is limited: a data plan,
/// roaming, or over its limit. Unknown counts as not metered: no connection at all, where the
/// check fails on its own.
#[cfg(windows)]
pub fn metered_connection() -> bool {
    match windows_metered() {
        Ok(metered) => metered,
        Err(error) => {
            tracing::debug!(error = %error, "connection cost unknown");
            false
        }
    }
}

#[cfg(windows)]
fn windows_metered() -> windows::core::Result<bool> {
    use windows::Networking::Connectivity::{NetworkCostType, NetworkInformation};

    let cost = NetworkInformation::GetInternetConnectionProfile()?.GetConnectionCost()?;
    let cost_type = cost.NetworkCostType()?;
    Ok(cost_type == NetworkCostType::Fixed
        || cost_type == NetworkCostType::Variable
        || cost.Roaming()?
        || cost.OverDataLimit()?)
}

/// Other systems give no portable answer; ARCHITECTURE §10.2 plans a setting there.
#[cfg(not(windows))]
pub fn metered_connection() -> bool {
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOW: u64 = 1_800_000_000;
    const HOUR: u64 = 60 * 60;

    #[test]
    fn the_first_check_is_due_at_once() {
        assert!(check_due(NOW, None, false));
    }

    #[test]
    fn a_check_is_due_once_a_day() {
        assert!(!check_due(NOW, Some(NOW - 23 * HOUR), false));
        assert!(check_due(NOW, Some(NOW - 24 * HOUR), false));
    }

    #[test]
    fn nothing_is_checked_on_a_metered_connection() {
        assert!(!check_due(NOW, None, true));
        assert!(!check_due(NOW, Some(NOW - 30 * 24 * HOUR), true));
    }

    #[test]
    fn a_clock_set_back_does_not_stop_the_checks() {
        assert!(check_due(NOW, Some(NOW + 10 * HOUR), false));
    }
}
