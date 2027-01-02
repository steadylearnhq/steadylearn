// Package health_test tests src/api/health through Gin, against the package's
// own Postgres container.
package health_test

import (
	"os"
	"testing"

	"steadylearn-api/tests/testutil"
)

func TestMain(m *testing.M) {
	os.Exit(testutil.Run(m))
}
